import { type Address, encodeFunctionData, parseUnits } from "viem";

import { positionsOf } from "@/features/money/ledger";
import { findReasonNotToBuy } from "@/features/money/price-guard";
import { computePoolPrice, quoteSwap } from "@/features/money/swap-quote";
import { TRADE_ACTION, TRADE_SIDE } from "@/features/money/trade.constants";
import {
  StrategyError,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import { listPricedSymbols } from "@/features/strategies/rules/buy-guards";
import { findOffScheduleReason } from "@/features/strategies/rules/off-schedule";
import {
  DEFAULT_SLIPPAGE_BPS,
  STOCK_DECIMALS,
  TEST_MARKET,
  TRADE_CHAIN,
  TRADE_DEADLINE_SECONDS,
} from "@/features/strategies/trading/trade.constants";
import { planRebalance } from "@/features/strategies/trading/rebalance";
import { basketAbi } from "@/infrastructure/chain/stock-market.abi";
import type { StockChain } from "@/infrastructure/chain/stock-market";

import {
  asStock,
  asUsdc,
  checkBuyRules,
  checkWallet,
  computeLeastOut,
  findApprovals,
  findStockMarkets,
  type ListStocks,
  type PlanRequest,
  refuse,
  ROUNDING_UNITS,
  toPurchase,
  toTradeRef,
  toUsdcUnits,
  type WalletCall,
} from "./plan";

type RebalanceRequest = Extract<
  PlanRequest,
  { action: typeof TRADE_ACTION.rebalance }
>;

const SCALE = 1_000_000_000n;

// A pool's own price for a stock, to put it back where its rules want it at what it would really be traded at
const priceFrom =
  (pools: Map<string, { pool: Parameters<typeof computePoolPrice>[0] }>) =>
  (symbol: string) => {
    const market = pools.get(symbol);
    return market ? computePoolPrice(market.pool) : undefined;
  };

/// What putting a strategy bought from a wallet back inside its cap and its band would do, and the transactions the wallet sends for it: what
/// has drifted past them is sold, and what that frees is spent on what is under its target. The purchase is never more than the sale is sure to
/// bring in, and a purchase the strategy's rules don't allow is left out, so a stock over its cap is always brought back. Nothing is sent here.
export async function planRebalanceTrade(
  service: StrategyService,
  chain: StockChain,
  marketPrices: () => Promise<Record<string, number>>,
  ownerId: string,
  id: string,
  request: RebalanceRequest,
  now = new Date(),
  listed: ListStocks = async () => []
) {
  const record = await service.getOwned(ownerId, id);
  if (record.status === "closed") refuse("This strategy is closed", 409);
  if (record.status !== "live" || record.funding?.mode !== "live")
    refuse(
      "Only a strategy that trades from your wallet can be put back here",
      409
    );
  const from = request.wallet as Address;
  checkWallet(record, from);
  const waiting = findOffScheduleReason(record.rules, now);
  if (waiting) refuse(waiting, 409);

  const held = positionsOf(record.ledger ?? []).holdings;
  const markets = await findStockMarkets(
    chain,
    held.map(({ symbol }) => symbol)
  );
  const marketOf = new Map(markets.map(market => [market.symbol, market]));
  const plan = planRebalance(record, priceFrom(marketOf));
  if (!plan.isNeeded)
    refuse(
      "Every stock is inside its band and its cap, so there is nothing to put back",
      409
    );

  const slippage = request.slippageBps ?? DEFAULT_SLIPPAGE_BPS;
  const sells = await Promise.all(
    plan.trades
      .filter(({ side }) => side === TRADE_SIDE.sell)
      .map(async ({ symbol, units }) => {
        const market = marketOf.get(symbol)!;
        const wanted = parseUnits(
          units.toFixed(STOCK_DECIMALS),
          STOCK_DECIMALS
        );
        const balance = await chain.balance(market.token, from);
        if (balance + ROUNDING_UNITS < wanted)
          refuse(
            `Your wallet holds ${asStock(balance)} ${symbol}, less than the ${asStock(wanted)} to sell`
          );
        const amountIn = wanted < balance ? wanted : balance;
        return {
          ...market,
          amountIn,
          ...quoteSwap(market.pool, TRADE_SIDE.sell, amountIn, slippage),
        };
      })
  );
  if (sells.some(({ amountOut }) => amountOut === 0n))
    refuse("That is too little to trade");

  // Only what the sales are sure to bring in is spent, after their slippage
  const proceeds = sells.reduce((sum, { minOut }) => sum + minOut, 0n);
  const wantedBuys = plan.trades
    .filter(({ side }) => side === TRADE_SIDE.buy)
    .map(({ symbol, value }) => ({
      ...marketOf.get(symbol)!,
      wanted: toUsdcUnits(value),
    }));
  const wantedTotal = wantedBuys.reduce((sum, { wanted }) => sum + wanted, 0n);
  const share =
    wantedTotal > proceeds ? (proceeds * SCALE) / wantedTotal : SCALE;
  let buys = wantedBuys
    .map(({ wanted, ...market }) => ({
      ...market,
      amountIn: (wanted * share) / SCALE,
    }))
    .filter(({ amountIn }) => amountIn > 0n)
    .map(leg => ({
      ...leg,
      ...quoteSwap(leg.pool, TRADE_SIDE.buy, leg.amountIn, slippage),
    }));

  let skipped: string | undefined;
  if (buys.length) {
    const market = await marketPrices().catch(() =>
      refuse(
        "We couldn't check the market price just now. Try again in a moment",
        503
      )
    );
    skipped = findReasonNotToBuy(
      buys.map(({ symbol, pool }) => ({
        symbol,
        price: computePoolPrice(pool),
      })),
      market
    );
    if (!skipped) {
      try {
        // No new money goes in, so what the rules say about how much may be put in isn't asked: only the ones about what is bought and when
        const purchase = { ...toPurchase(record, 0, buys), invested: 0 };
        const traded = buys.map(({ symbol }) => symbol);
        const stocks = await listed(listPricedSymbols(record.rules, traded));
        checkBuyRules(record.rules, purchase, stocks);
      } catch (error) {
        if (!(error instanceof StrategyError)) throw error;
        skipped = error.message;
      }
    }
    if (skipped) buys = [];
  }

  const deadline = BigInt(
    Math.floor(now.getTime() / 1000) + TRADE_DEADLINE_SECONDS
  );
  const toLegs = (
    stocks: { token: Address; amountIn: bigint; minOut: bigint }[]
  ) =>
    stocks.map(({ token, amountIn, minOut }) => ({
      stock: token,
      amountIn,
      minOut,
    }));
  const sellApprovals = await findApprovals(
    chain,
    from,
    sells.map(({ token, symbol, amountIn }) => ({
      token,
      label: symbol,
      need: amountIn,
    }))
  );
  const sellCall = {
    to: TEST_MARKET.basket as Address,
    data: encodeFunctionData({
      abi: basketAbi,
      functionName: TRADE_SIDE.sell,
      args: [toTradeRef(id), toLegs(sells), deadline],
    }),
    label: "Sell what is over",
    isTrade: true,
  };

  const bounded = buys.map(leg => ({
    ...leg,
    minOut: computeLeastOut(record, leg.symbol, leg.amountIn, leg.minOut),
  }));
  const buyApprovals = bounded.length
    ? await findApprovals(chain, from, [
        {
          token: TEST_MARKET.usdc as Address,
          label: "USDC",
          need: bounded.reduce((sum, { amountIn }) => sum + amountIn, 0n),
        },
      ])
    : [];
  const buyCalls = bounded.length
    ? [
        {
          to: TEST_MARKET.basket as Address,
          data: encodeFunctionData({
            abi: basketAbi,
            functionName: TRADE_SIDE.buy,
            args: [toTradeRef(id), toLegs(bounded), deadline],
          }),
          label: "Buy what is under",
          isTrade: true,
        },
      ]
    : [];

  const preview = [
    ...sells.map(({ symbol, amountIn, amountOut, minOut, impact }) => ({
      symbol,
      side: TRADE_SIDE.sell,
      usdc: asUsdc(amountOut),
      units: asStock(amountIn),
      price: asUsdc(amountOut) / asStock(amountIn),
      minimum: asUsdc(minOut),
      impact,
    })),
    ...bounded.map(({ symbol, amountIn, amountOut, minOut, impact }) => ({
      symbol,
      side: TRADE_SIDE.buy,
      usdc: asUsdc(amountIn),
      units: asStock(amountOut),
      price: asUsdc(amountIn) / asStock(amountOut),
      minimum: asStock(minOut),
      impact,
    })),
  ];

  return {
    chainId: TRADE_CHAIN.id,
    calls: [
      ...sellApprovals,
      sellCall,
      ...buyApprovals,
      ...buyCalls,
    ] as WalletCall[],
    legs: preview,
    // What leaves the wallet net: what is bought less what is sold, which is about nothing when the sale pays for it
    total: preview.reduce(
      (sum, { side, usdc }) => sum + (side === TRADE_SIDE.buy ? usdc : -usdc),
      0
    ),
    note: skipped
      ? `The buys are left out, so the sale stays as USDC in your wallet: ${skipped}`
      : undefined,
  };
}
