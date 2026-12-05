import { type Address, encodeDeployData, type Hex } from "viem";

import { positionsOf } from "@/features/money/ledger";
import { marketSymbol } from "@/features/money/venue-prices";
import { fill } from "@/features/strategies/lifecycle/strategy-lifecycle";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import {
  TEST_MARKET,
  TRADE_CHAIN,
} from "@/features/strategies/trading/trade.constants";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import { strategyFundAbi } from "@/infrastructure/chain/invest.abi";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";
import { poolFactoryAbi } from "@/infrastructure/chain/stock-market.abi";
import type { StockChain } from "@/infrastructure/chain/stock-market";
import { STRATEGY_FUND_BYTECODE } from "@/infrastructure/chain/strategy-fund.bytecode";

import { type Call, refuse, sameAddress } from "./call";
import {
  DEPOSIT_CEILING_USDC,
  FUND_SLIPPAGE_BPS,
  type InvestMarket,
  MAX_FUND_STOCKS,
} from "./invest.constants";
import type { PlanFundRequest } from "./invest.schema";

const BPS = 10_000;
// A pause is written in trading days; the contract counts seconds, and there are five trading days in seven
const SECONDS_PER_TRADING_DAY = (86_400 * 7) / 5;

// The rules a fund's contract holds to. Anything else a strategy says is not carried, and the person is told which.
const CARRIED: string[] = [
  RULE_TYPE.budget,
  RULE_TYPE.maxWeight,
  RULE_TYPE.stopLoss,
  RULE_TYPE.takeProfit,
  RULE_TYPE.portfolioStop,
];

type Of<T extends RuleSpec["type"]> = Extract<RuleSpec, { type: T }>;

const ruleOf = <T extends RuleSpec["type"]>(rules: RuleSpec[], type: T) =>
  rules.find((rule): rule is Of<T> => rule.type === type);

const bps = (fraction: number) => Math.round(fraction * BPS);

export function fundStocks(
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
    refuse(`A fund holds at most ${MAX_FUND_STOCKS} stocks`);
  return symbols;
}

export function fundRules(rules: RuleSpec[], stockCount: number) {
  const cap = ruleOf(rules, RULE_TYPE.maxWeight)?.limit ?? 1;
  // Money goes into the stocks in equal parts, so a cap under an equal part would refuse every buy
  if (cap * stockCount < 1 - 1e-9)
    refuse(
      `Its ${Math.round(cap * 100)}% cap is under an equal part of ${stockCount} stocks`
    );

  const asked = ruleOf(rules, RULE_TYPE.budget)?.amount ?? DEPOSIT_CEILING_USDC;
  const budget = Math.min(asked, DEPOSIT_CEILING_USDC);
  const stop = ruleOf(rules, RULE_TYPE.portfolioStop);
  const stopLoss = ruleOf(rules, RULE_TYPE.stopLoss)?.limit ?? 0;
  const takeProfit = ruleOf(rules, RULE_TYPE.takeProfit)?.limit ?? 0;
  // The contract counts in 16 bits, and a stop of all of it would never fire
  if (stopLoss >= 1 || (stop && stop.limit >= 1) || takeProfit > 6)
    refuse("One of its stops is out of the range a fund can hold");

  return {
    budget: BigInt(Math.round(budget * 10 ** USDC_DECIMALS)),
    maxWeightBps: bps(cap),
    // The test pools are not the real market a liquidity rule is about, so it is not carried
    minPoolDepth: 0n,
    maxSlippageBps: FUND_SLIPPAGE_BPS,
    stopLossBps: bps(stopLoss),
    takeProfitBps: bps(takeProfit),
    portfolioStopBps: bps(stop?.limit ?? 0),
    pauseSeconds: Math.round((stop?.pause ?? 0) * SECONDS_PER_TRADING_DAY),
    approvalRequired: false,
  };
}

export const notCarried = (rules: RuleSpec[]) => [
  ...new Set(
    rules.map(({ type }) => type).filter(type => !CARRIED.includes(type))
  ),
];

async function setupsOf(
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

// The one transaction that makes the fund, from the person's wallet, which makes them its manager
export async function planFund(
  client: InvestClient,
  chain: StockChain,
  market: InvestMarket,
  record: StrategyRecord,
  { symbol }: Pick<PlanFundRequest, "symbol">
) {
  const stocks = fundStocks(record);
  const rules = fundRules(record.rules, stocks.length);
  const setups = await setupsOf(client, chain, market, stocks);
  const data = encodeDeployData({
    abi: strategyFundAbi,
    bytecode: STRATEGY_FUND_BYTECODE,
    args: [
      record.name,
      symbol,
      market.callbackProxy,
      TEST_MARKET.usdc,
      market.keeper,
      rules,
      setups,
    ],
  });
  const calls: Call[] = [{ label: "Publish the fund", data }];
  return {
    chainId: TRADE_CHAIN.id,
    calls,
    stocks,
    mostUsdc: Number(rules.budget) / 10 ** USDC_DECIMALS,
    notCarried: notCarried(record.rules),
  };
}

// Where the fund is, once the transaction is checked to have made exactly the contract planned: a fund is only listed if its code is ours
export async function confirmFund(
  client: InvestClient,
  planned: Hex,
  wallet: Address,
  hash: Hex
) {
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") refuse("The network turned it down");
  const sent = await client.getTransaction({ hash });
  const isTheFund =
    !sent.to &&
    sameAddress(sent.from, wallet) &&
    sent.input.toLowerCase() === planned.toLowerCase();
  if (!isTheFund || !receipt.contractAddress)
    return refuse("That transaction didn't publish this strategy");
  return {
    address: receipt.contractAddress,
    block: Number(receipt.blockNumber),
  };
}
