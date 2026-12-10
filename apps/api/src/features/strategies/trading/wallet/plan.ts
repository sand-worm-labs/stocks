import {
  type Address,
  encodeFunctionData,
  erc20Abi,
  formatUnits,
  type Hex,
  keccak256,
  maxUint256,
  parseUnits,
  toBytes,
} from "viem";
import { z } from "zod";

import {
  TRADE_ACTION,
  TRADE_SIDE,
  type TradeSide,
} from "@/features/money/trade.constants";
import {
  fill,
  StrategyError,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import {
  ThinPoolError,
  WaitForRulesError,
} from "@/features/strategies/lifecycle/strategy-error";
import { findOffScheduleReason } from "@/features/strategies/rules/off-schedule";
import {
  findBuyRefusal,
  findWaitingRefusal,
  listPricedSymbols,
  isWaitingRule,
  limitPriceOf,
  testOnlyOf,
  type Listed,
} from "@/features/strategies/rules/buy-guards";
import { positionsOf } from "@/features/money/ledger";
import {
  DEFAULT_SLIPPAGE_BPS,
  MAX_SLIPPAGE_BPS,
  MIN_BUY_AMOUNT,
  STOCK_DECIMALS,
  TEST_MARKET,
  TESTNET_DEPOSIT_MAX,
  TRADE_CHAIN,
  TRADE_DEADLINE_SECONDS,
} from "@/features/strategies/trading/trade.constants";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import { basketAbi } from "@/infrastructure/chain/stock-market.abi";
import type { Pool, StockChain } from "@/infrastructure/chain/stock-market";
import { findReasonNotToBuy } from "@/features/money/price-guard";
import { computePoolPrice, quoteSwap } from "@/features/money/swap-quote";
import { marketSymbol } from "@/features/money/venue-prices";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// A wallet may hold this much less of a stock than the ledger says, from rounding, and still sell "all" of it
export const ROUNDING_UNITS = 10n;

const wallet = z.string().regex(/^0x[a-fA-F0-9]{40}$/);
const amount = z.number().positive().finite().max(TESTNET_DEPOSIT_MAX);
const symbols = z.array(z.string().min(1).max(20)).max(50).optional();
const slippageBps = z.number().int().min(1).max(MAX_SLIPPAGE_BPS).optional();

export const planSchema = z.discriminatedUnion("action", [
  // Starts a ready strategy, or puts more into one that is trading. Naming one symbol buys only that stock.
  z.object({
    action: z.literal(TRADE_ACTION.buy),
    wallet,
    amount,
    symbols,
    slippageBps,
    // The person has been told a pool is thinner than their rule allows, and still wants to buy
    buyThinPool: z.boolean().optional(),
  }),
  // A share of what is held, or about `amount` USDC of it
  z.object({
    action: z.literal(TRADE_ACTION.sell),
    wallet,
    symbols,
    share: z.number().gt(0).max(1).optional(),
    amount: amount.optional(),
    slippageBps,
  }),
  // Everything it holds, to close it
  z.object({ action: z.literal(TRADE_ACTION.close), wallet, slippageBps }),
  // What it holds put back inside its cap and its band: what has drifted past them sold, and what that frees spent on what is under its target
  z.object({ action: z.literal(TRADE_ACTION.rebalance), wallet, slippageBps }),
]);

export type PlanRequest = z.infer<typeof planSchema>;

// What a strategy's trades are marked with on the chain, so a transaction can only be recorded for the strategy it was made for
export const toTradeRef = (strategyId: string): Hex =>
  keccak256(toBytes(strategyId));

export type Wanted = {
  symbol: string;
  token: Address;
  pool: Pool;
  amountIn: bigint;
};

export const toUsdcUnits = (value: number) =>
  parseUnits(value.toFixed(USDC_DECIMALS), USDC_DECIMALS);
export const asUsdc = (value: bigint) =>
  Number(formatUnits(value, USDC_DECIMALS));
export const asStock = (value: bigint) =>
  Number(formatUnits(value, STOCK_DECIMALS));
export const refuse = (
  message: string,
  status: StrategyError["status"] = 422
): never => {
  throw new StrategyError(message, status);
};

// The token and pool of each stock named, refused if the market has none for one of them
export async function findStockMarkets(chain: StockChain, names: string[]) {
  const tokens = await chain.tokens();
  return Promise.all(
    names.map(async symbol => {
      const token =
        tokens.get(marketSymbol(symbol)) ??
        refuse(`There is no ${symbol} to trade on ${TRADE_CHAIN.name}`);
      const pool =
        (await chain.pool(token)) ??
        refuse(`There is no pool for ${symbol} on ${TRADE_CHAIN.name}`);
      return { symbol, token, pool };
    })
  );
}

export function checkWallet({ funding }: StrategyRecord, from: Address) {
  if (funding?.from && funding.from.toLowerCase() !== from.toLowerCase())
    refuse(
      `This strategy was bought from ${funding.from}. Connect that wallet to trade it`,
      409
    );
}

// Which stocks get how much of a purchase: the research's own orders to start, then the mix the strategy already holds
async function spendOf(
  chain: StockChain,
  record: StrategyRecord,
  total: number,
  only: string[] | undefined
) {
  if (record.status === "draft") {
    if (record.stage !== "ready") refuse("It isn't ready to trade", 409);
    const { plan, holdings } = fill(record, total);
    if (plan === 0)
      refuse(
        "It has no stocks lined up to buy yet. Open the strategy and press Review and trade again, or ask the agent to make it ready to buy",
        409
      );
    if (total > plan + 0.005)
      refuse(
        `This strategy's budget is ${plan.toFixed(2)} USDC. Raise the budget in its rules to put in more`,
        400
      );
    return holdings.map(({ symbol, cost }) => ({ symbol, spend: cost }));
  }

  const held = positionsOf(record.ledger ?? []).holdings;
  if (!held.length) refuse("It holds nothing to add to", 409);
  // Valued at the pools' own prices, which is what the purchase is made at
  const market = await findStockMarkets(
    chain,
    held.map(({ symbol }) => symbol)
  );
  const valued = held.map((holding, i) => {
    const price = computePoolPrice(market[i]!.pool);
    return { ...holding, value: holding.units * price };
  });
  const cap =
    record.rules.find(rule => rule.type === RULE_TYPE.maxWeight)?.limit ?? 1;

  const [symbol] = only ?? [];
  if (symbol) {
    const position =
      valued.find(holding => holding.symbol === symbol) ??
      refuse(`${symbol} isn't in this strategy`);
    const worth = valued.reduce((sum, { value }) => sum + value, 0);
    if ((position.value + total) / (worth + total) > cap + 0.001)
      refuse(`That would put ${symbol} past the ${Math.round(cap * 100)}% cap`);
    return [{ symbol, spend: total }];
  }

  return spreadOf(valued, total, cap);
}

// More money is spread as the strategy is spread now, which leaves every stock's share as it was. A stock that has grown past the cap gets none,
// unless all of them are past it (too few stocks for the cap), when none can be favoured.
export function spreadOf(
  valued: { symbol: string; value: number }[],
  total: number,
  cap: number
) {
  const worth = valued.reduce((sum, { value }) => sum + value, 0);
  const under = valued.filter(({ value }) => value / worth <= cap + 0.001);
  const targets = under.length ? under : valued;
  const among = targets.reduce((sum, { value }) => sum + value, 0);
  return targets.map(({ symbol, value }) => ({
    symbol,
    spend: (value / among) * total,
  }));
}

async function planBuyLegs(
  chain: StockChain,
  record: StrategyRecord,
  request: Extract<PlanRequest, { action: typeof TRADE_SIDE.buy }>
): Promise<Wanted[]> {
  if (request.amount < MIN_BUY_AMOUNT)
    refuse(`The least you can buy is ${MIN_BUY_AMOUNT} USDC`, 400);
  const spends = await spendOf(chain, record, request.amount, request.symbols);
  const market = await findStockMarkets(
    chain,
    spends.map(({ symbol }) => symbol)
  );
  return market
    .map((stock, i) => ({ ...stock, amountIn: toUsdcUnits(spends[i]!.spend) }))
    .filter(leg => leg.amountIn > 0n);
}

async function sellLegs(
  chain: StockChain,
  record: StrategyRecord,
  from: Address,
  request: Exclude<PlanRequest, { action: typeof TRADE_SIDE.buy }>
): Promise<Wanted[]> {
  if (record.status !== "live") refuse("It isn't trading", 409);
  const all = positionsOf(record.ledger ?? []).holdings;
  const named =
    request.action === TRADE_SIDE.sell && request.symbols?.length
      ? request.symbols
      : undefined;
  const held = named ? all.filter(({ symbol }) => named.includes(symbol)) : all;
  if (!held.length) refuse("That isn't held");

  const market = await findStockMarkets(
    chain,
    held.map(({ symbol }) => symbol)
  );
  const owned = held.map((holding, i) => ({
    ...market[i]!,
    raw: BigInt(Math.round(holding.units * 10 ** STOCK_DECIMALS)),
  }));

  // A sale asked for in USDC is that part of what selling all of them would bring
  let share = 1;
  if (request.action === TRADE_SIDE.sell) {
    share = request.share ?? 1;
    if (request.amount !== undefined) {
      const everything = owned.reduce(
        (sum, { pool, raw }) =>
          sum + asUsdc(quoteSwap(pool, TRADE_SIDE.sell, raw, 0).amountOut),
        0
      );
      share = Math.min(request.amount / everything, 1);
    }
  }

  const legs = await Promise.all(
    owned.map(async ({ raw, ...stock }) => {
      const wanted =
        share === 1
          ? raw
          : (raw * BigInt(Math.round(share * 1e9))) / 1_000_000_000n;
      const balance = await chain.balance(stock.token, from);
      if (balance + ROUNDING_UNITS < wanted)
        refuse(
          `Your wallet holds ${asStock(balance)} ${stock.symbol}, less than the ${asStock(wanted)} to sell`
        );
      return { ...stock, amountIn: wanted < balance ? wanted : balance };
    })
  );
  return legs.filter(leg => leg.amountIn > 0n);
}

// The stocks as the market lists them, with the prices over time of those named, which the rules about the market read
export type ListStocks = (symbols: string[]) => Promise<Listed[]>;

// What the rules about buying are checked against: this buy, and what is already in
export function toPurchase(
  record: StrategyRecord,
  amount: number,
  quoted: { symbol: string; amountIn: bigint; amountOut: bigint }[]
) {
  const { holdings } = positionsOf(record.ledger ?? []);
  return {
    amount,
    invested: holdings.reduce((sum, { cost }) => sum + cost, 0),
    legs: quoted.map(({ symbol, amountIn, amountOut }) => ({
      symbol,
      price: asUsdc(amountIn) / asStock(amountOut),
    })),
  };
}

// The fewest tokens a buy may hand over: what the slippage allows, or more when a limit price asks for it
export function computeLeastOut(
  { rules }: StrategyRecord,
  symbol: string,
  amountIn: bigint,
  minOut: bigint
) {
  const limit = limitPriceOf(rules, symbol);
  if (limit === undefined) return minOut;
  const units = (asUsdc(amountIn) / limit).toFixed(STOCK_DECIMALS);
  const atLimit = parseUnits(units, STOCK_DECIMALS);
  return atLimit > minOut ? atLimit : minOut;
}

// Every rule about buying must allow it. A rule that can't ever be met by waiting (a budget, the most per buy, a limit price) refuses
// first. One that may allow it later (a dip, a price past a level) says the buy can wait for it, in the strategy's vault, when
// `canWait`. The liquidity floor is checked last and alone, so the person is asked about a thin pool only when nothing else stands in the
// way, and their yes lifts that rule for this buy only. A stock with no pool on Base is asked about too.
export function checkBuyRules(
  rules: StrategyRecord["rules"],
  purchase: Parameters<typeof findBuyRefusal>[1],
  stocks: Listed[],
  isThinPoolAccepted = false,
  canWait = false
) {
  const isFloor = ({ type }: (typeof rules)[number]) =>
    type === RULE_TYPE.minLiquidity;
  const others = rules.filter(rule => !isFloor(rule) && !isWaitingRule(rule));
  const refusal = findBuyRefusal(others, purchase, stocks);
  if (refusal) refuse(refusal, 409);

  const waiting = findWaitingRefusal(rules, purchase, stocks);
  if (waiting && canWait && waiting.canWait)
    throw new WaitForRulesError(waiting.reason);
  if (waiting) refuse(waiting.reason, 409);
  if (isThinPoolAccepted) return;

  // A missing pool is said before the floor, which would only call it a thin one
  const testOnly = testOnlyOf(purchase, stocks);
  if (testOnly.length)
    throw new ThinPoolError(
      `No pool on Base for ${testOnly.join(", ")}. This buys on our test market only.`
    );

  const floors = rules.filter(isFloor);
  const thin = findBuyRefusal(floors, purchase, stocks);
  if (thin) throw new ThinPoolError(thin);
}

// A transaction the wallet is to send. `isTrade` marks one that trades, which the app records when it is mined, apart from the leave that comes first.
export type WalletCall = {
  to: Address;
  data: Hex;
  label: string;
  isTrade?: boolean;
};

// The leave the basket needs to take what is spent, for each token that doesn't have it yet
export async function findApprovals(
  chain: StockChain,
  from: Address,
  spent: { token: Address; label: string; need: bigint }[]
): Promise<WalletCall[]> {
  const approvals = await Promise.all(
    spent.map(async ({ token, label, need }) => {
      const allowed = await chain.allowance(token, from, TEST_MARKET.basket);
      if (allowed >= need) return undefined;
      // Without limit, so it is asked once: the basket can only ever take from the wallet that is calling it
      const data = encodeFunctionData({
        abi: erc20Abi,
        functionName: "approve",
        args: [TEST_MARKET.basket, maxUint256],
      });
      return { to: token, data, label: `Allow trading ${label}` };
    })
  );
  return approvals.filter(call => call !== undefined);
}

// What a trade would do, and the transactions the person's wallet has to send for it, in order. Nothing is sent or recorded here.
export async function planTrade(
  service: StrategyService,
  chain: StockChain,
  // What each stock's token really trades at, which a purchase is checked against
  marketPrices: () => Promise<Record<string, number>>,
  ownerId: string,
  id: string,
  request: PlanRequest,
  now = new Date(),
  // Each stock's daily prices and pool on the real market, asked for only when a rule reads them
  listed: ListStocks = async () => []
) {
  // A rebalance is two trades in one plan, which planRebalanceTrade works out
  if (request.action === TRADE_ACTION.rebalance)
    throw new Error("A rebalance is planned by planRebalanceTrade");
  const record = await service.getOwned(ownerId, id);
  if (record.status === "closed") refuse("This strategy is closed", 409);
  if (record.status === "live" && record.funding?.mode !== "live")
    refuse(
      "This strategy is a simulated one from before trades used real test USDC. It can only be closed",
      409
    );

  const from = request.wallet as Address;
  checkWallet(record, from);
  // Not a buying day: once everything else is checked, the buy is offered the vault, which buys on the next day it can
  const offSchedule =
    request.action === TRADE_SIDE.buy
      ? findOffScheduleReason(record.rules, now)
      : undefined;

  const side: TradeSide =
    request.action === TRADE_SIDE.buy ? TRADE_SIDE.buy : TRADE_SIDE.sell;
  const wanted =
    request.action === TRADE_SIDE.buy
      ? await planBuyLegs(chain, record, request)
      : await sellLegs(chain, record, from, request);
  if (!wanted.length) refuse("There is nothing to trade");
  if (side === TRADE_SIDE.buy) {
    const market = await marketPrices().catch(() =>
      refuse(
        "We couldn't check the market price just now. Try again in a moment",
        503
      )
    );
    const pools = wanted.map(({ symbol, pool }) => ({
      symbol,
      price: computePoolPrice(pool),
    }));
    const reason = findReasonNotToBuy(pools, market);
    if (reason) refuse(reason, 409);
  }

  const slippage = request.slippageBps ?? DEFAULT_SLIPPAGE_BPS;
  const quoted = wanted.map(leg => ({
    ...leg,
    ...quoteSwap(leg.pool, side, leg.amountIn, slippage),
  }));
  if (quoted.some(({ amountOut }) => amountOut === 0n))
    refuse("That is too little to trade");

  // Checked on the quote, so a price rule is about what would really be paid
  if (request.action === TRADE_SIDE.buy) {
    const purchase = toPurchase(record, request.amount, quoted);
    const traded = purchase.legs.map(({ symbol }) => symbol);
    const stocks = await listed(listPricedSymbols(record.rules, traded));
    checkBuyRules(record.rules, purchase, stocks, request.buyThinPool, true);
    if (offSchedule) throw new WaitForRulesError(offSchedule);
  }

  if (side === TRADE_SIDE.buy) {
    const total = quoted.reduce((sum, { amountIn }) => sum + amountIn, 0n);
    const balance = await chain.balance(TEST_MARKET.usdc, from);
    if (balance < total)
      refuse(
        `Your wallet holds ${asUsdc(balance).toFixed(2)} test USDC, less than the ${asUsdc(total).toFixed(2)} this needs`
      );
  }

  // The basket takes what it swaps, so it needs leave to, once for each token
  const spent =
    side === TRADE_SIDE.buy
      ? [
          {
            token: TEST_MARKET.usdc as Address,
            label: "USDC",
            need: quoted.reduce((sum, { amountIn }) => sum + amountIn, 0n),
          },
        ]
      : quoted.map(({ token, symbol, amountIn }) => ({
          token,
          label: symbol,
          need: amountIn,
        }));
  const approvals = await findApprovals(chain, from, spent);

  const deadline = BigInt(
    Math.floor(now.getTime() / 1000) + TRADE_DEADLINE_SECONDS
  );
  // The price may move before the wallet signs: a limit buy takes no less than its limit price allows
  const bounded =
    side === TRADE_SIDE.buy
      ? quoted.map(leg => ({
          ...leg,
          minOut: computeLeastOut(record, leg.symbol, leg.amountIn, leg.minOut),
        }))
      : quoted;
  const legs = bounded.map(({ token, amountIn, minOut }) => ({
    stock: token,
    amountIn,
    minOut,
  }));
  const data = encodeFunctionData({
    abi: basketAbi,
    functionName: side,
    args: [toTradeRef(id), legs, deadline],
  });
  const trade = {
    to: TEST_MARKET.basket as Address,
    data,
    label: side === TRADE_SIDE.buy ? "Buy" : "Sell",
  };

  const preview = bounded.map(
    ({ symbol, amountIn, amountOut, minOut, impact }) => {
      const usdc = asUsdc(side === TRADE_SIDE.buy ? amountIn : amountOut);
      const units = asStock(side === TRADE_SIDE.buy ? amountOut : amountIn);
      const minimum =
        side === TRADE_SIDE.buy ? asStock(minOut) : asUsdc(minOut);
      return {
        symbol,
        side,
        usdc,
        units,
        price: usdc / units,
        minimum,
        impact,
      };
    }
  );

  return {
    chainId: TRADE_CHAIN.id,
    calls: [...approvals, { ...trade, isTrade: true }] as WalletCall[],
    legs: preview,
    total: preview.reduce((sum, { usdc }) => sum + usdc, 0),
  };
}
