import type { Address, Hex } from "viem";

import { positionsOf } from "@/features/money/ledger";
import { marketSymbol } from "@/features/money/venue-prices";
import { fill } from "@/features/strategies/lifecycle/strategy-lifecycle";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import { TEST_MARKET } from "@/features/strategies/trading/trade.constants";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";
import { poolFactoryAbi } from "@/infrastructure/chain/stock-market.abi";
import type { StockChain } from "@/infrastructure/chain/stock-market";

import { refuse, sameAddress } from "./call";
import {
  DEPOSIT_CEILING_USDC,
  FUND_SLIPPAGE_BPS,
  type InvestMarket,
  MAX_FUND_STOCKS,
} from "./invest.constants";
import { NO_SCHEDULE, toOnchainSchedule } from "./vault-schedule";

// What a strategy becomes in a vault's contract, whether a person's own or the one a fund holds

const BPS = 10_000;
// A pause is written in trading days; the contract counts seconds, and there are five trading days in seven
const SECONDS_PER_TRADING_DAY = (86_400 * 7) / 5;

// Rules the contract can't check itself: the app works out the answer and the keeper posts it (`vault-signals.ts`)
export const BUY_GATES: string[] = [
  RULE_TYPE.condition,
  RULE_TYPE.buyWhen,
  RULE_TYPE.buyDip,
];

type Of<T extends RuleSpec["type"]> = Extract<RuleSpec, { type: T }>;

const rulesOf = <T extends RuleSpec["type"]>(rules: RuleSpec[], type: T) =>
  rules.filter((rule): rule is Of<T> => rule.type === type);

const ruleOf = <T extends RuleSpec["type"]>(rules: RuleSpec[], type: T) =>
  rules.find((rule): rule is Of<T> => rule.type === type);

const bps = (fraction: number) => Math.round(fraction * BPS);

const usdcUnits = (amount: number) =>
  BigInt(Math.round(amount * 10 ** USDC_DECIMALS));

// Several rules of one kind hold together, so the strictest of them is the one the contract is given
const least = (values: number[]) =>
  values.length ? Math.min(...values) : undefined;

const most = (values: number[]) =>
  values.length ? Math.max(...values) : undefined;

export function vaultStocks(
  record: Pick<StrategyRecord, "status" | "ledger" | "orders" | "budget">
) {
  const held =
    record.status === "live"
      ? positionsOf(record.ledger ?? []).holdings
      : fill(record, record.budget).holdings;
  const symbols = held.map(({ symbol }) => symbol);
  if (!symbols.length)
    refuse("It has no stocks yet. Make it ready to buy first", 409);
  if (symbols.length > MAX_FUND_STOCKS)
    refuse(`A vault holds at most ${MAX_FUND_STOCKS} stocks`);
  return symbols;
}

function checkCap(cap: number, stockCount: number) {
  // Money goes into the stocks in equal parts, so a cap under an equal part would refuse every buy
  if (cap * stockCount >= 1 - 1e-9) return;
  refuse(
    `Its ${Math.round(cap * 100)}% cap is under an equal part of ${stockCount} stocks`
  );
}

// The limits and stops the contract has had since its first version
export function vaultRules(rules: RuleSpec[], stockCount: number) {
  const caps = rulesOf(rules, RULE_TYPE.maxWeight).map(({ limit }) => limit);
  const cap = least(caps) ?? 1;
  checkCap(cap, stockCount);

  const budgets = rulesOf(rules, RULE_TYPE.budget).map(({ amount }) => amount);
  const budget = Math.min(
    least(budgets) ?? DEPOSIT_CEILING_USDC,
    DEPOSIT_CEILING_USDC
  );
  const floors = rulesOf(rules, RULE_TYPE.minLiquidity);
  const floor = most(floors.map(({ amount }) => amount)) ?? 0;
  const stop = ruleOf(rules, RULE_TYPE.portfolioStop);
  const losses = rulesOf(rules, RULE_TYPE.stopLoss).map(({ limit }) => limit);
  const gains = rulesOf(rules, RULE_TYPE.takeProfit).map(({ limit }) => limit);
  const stopLoss = least(losses) ?? 0;
  const takeProfit = least(gains) ?? 0;
  // The contract counts in 16 bits, and a stop of all of it would never fire
  if (stopLoss >= 1 || (stop && stop.limit >= 1) || takeProfit > 6)
    refuse("One of its stops is out of the range a vault can hold");

  return {
    budget: usdcUnits(budget),
    maxWeightBps: bps(cap),
    minPoolDepth: usdcUnits(floor),
    maxSlippageBps: FUND_SLIPPAGE_BPS,
    stopLossBps: bps(stopLoss),
    takeProfitBps: bps(takeProfit),
    portfolioStopBps: bps(stop?.limit ?? 0),
    pauseSeconds: Math.round((stop?.pause ?? 0) * SECONDS_PER_TRADING_DAY),
    approvalRequired: rules.some(({ type }) => type === RULE_TYPE.approval),
  };
}

// The price limit of each stock in the vault's order, empty when no stock has one
function limitsOf(
  limits: { symbol: string; price: number }[],
  stocks: string[],
  pick: (prices: number[]) => number | undefined
) {
  const prices = stocks.map(stock => {
    const named = limits.filter(
      ({ symbol }) => symbol.toLowerCase() === stock.toLowerCase()
    );
    return pick(named.map(({ price }) => price)) ?? 0;
  });
  return prices.some(price => price > 0) ? prices.map(usdcUnits) : [];
}

// A vault keeps one share to sell on a fall, so two rules that ask for different ones can't both be held to
function fallShare(rules: RuleSpec[]) {
  const falls = rulesOf(rules, RULE_TYPE.sellOnFall);
  const shares = new Set(falls.map(({ share }) => share ?? 1));
  if (shares.size > 1)
    refuse("A vault holds to one share to sell on a fall. Make them agree");
  const [share] = shares;
  return share === undefined ? 0 : bps(share);
}

// The rules past the limits and stops: sizes, dates, prices, and what waits for the app's answer
export function vaultMoreRules(rules: RuleSpec[], stocks: string[]) {
  const perBuy = rulesOf(rules, RULE_TYPE.maxPerBuy);
  const invested = rulesOf(rules, RULE_TYPE.maxInvested);
  const trailing = rulesOf(rules, RULE_TYPE.trailingStop);
  const holds = rulesOf(rules, RULE_TYPE.minHold);
  const dates = rulesOf(rules, RULE_TYPE.sellBy).map(({ date }) => date);
  const schedule = ruleOf(rules, RULE_TYPE.schedule);
  const trail = least(trailing.map(({ limit }) => limit)) ?? 0;
  if (trail >= 1)
    refuse("One of its stops is out of the range a vault can hold");
  const [firstDate] = dates.toSorted();
  const sellAfter = firstDate
    ? BigInt(Date.parse(`${firstDate}T00:00:00Z`) / 1000)
    : 0n;
  const holdDays = most(holds.map(({ days }) => days)) ?? 0;

  return {
    maxPerBuy: usdcUnits(least(perBuy.map(({ amount }) => amount)) ?? 0),
    maxInvested: usdcUnits(least(invested.map(({ amount }) => amount)) ?? 0),
    trailingStopBps: bps(trail),
    minHoldSeconds: holdDays * 86_400,
    sellAfter,
    buyNeedsSignal: rules.some(({ type }) => BUY_GATES.includes(type)),
    sellsOnSignal: rules.some(({ type }) => type === RULE_TYPE.sellWhen),
    fallSellBps: fallShare(rules),
    schedule: schedule ? toOnchainSchedule(schedule) : NO_SCHEDULE,
    limitBuy: limitsOf(rulesOf(rules, RULE_TYPE.limitBuy), stocks, least),
    limitSell: limitsOf(rulesOf(rules, RULE_TYPE.limitSell), stocks, least),
  };
}

// A price limit on a stock the vault doesn't hold has nothing to hold to, and the person is told
export function notCarried(rules: RuleSpec[], stocks: string[]) {
  const held = stocks.map(stock => stock.toLowerCase());
  const isElsewhere = (rule: RuleSpec) =>
    (rule.type === RULE_TYPE.limitBuy || rule.type === RULE_TYPE.limitSell) &&
    !held.includes(rule.symbol.toLowerCase());
  return [...new Set(rules.filter(isElsewhere).map(({ type }) => type))];
}

export async function setupsOf(
  client: InvestClient,
  chain: StockChain,
  market: InvestMarket,
  symbols: string[]
) {
  const tokens = await chain.tokens();
  return Promise.all(
    symbols.map(async symbol => {
      const token =
        tokens.get(marketSymbol(symbol)) ??
        refuse(`The test market has no ${symbol}`);
      const pool = await client.readContract({
        address: TEST_MARKET.poolFactory,
        abi: poolFactoryAbi,
        functionName: "getPool",
        args: [token, TEST_MARKET.usdc, TEST_MARKET.tickSpacing],
      });
      return {
        token,
        pool,
        router: market.router,
        tickSpacing: TEST_MARKET.tickSpacing,
      };
    })
  );
}

// Where the contract is, once the transaction is checked to have made exactly the one planned: only our own code is ever listed
export async function confirmCreation(
  client: InvestClient,
  planned: Hex,
  wallet: Address,
  hash: Hex
) {
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") refuse("The network turned it down");
  const sent = await client.getTransaction({ hash });
  const isThePlanned =
    !sent.to &&
    sameAddress(sent.from, wallet) &&
    sent.input.toLowerCase() === planned.toLowerCase();
  if (!isThePlanned || !receipt.contractAddress)
    return refuse(
      "That transaction didn't make what was planned for this strategy"
    );
  return {
    address: receipt.contractAddress,
    block: Number(receipt.blockNumber),
  };
}
