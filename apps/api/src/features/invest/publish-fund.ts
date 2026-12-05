import type { Address } from "viem";

import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import {
  TEST_MARKET,
  TRADE_CHAIN,
} from "@/features/strategies/trading/trade.constants";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import { strategyFundAbi } from "@/infrastructure/chain/invest.abi";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";
import type { StockChain } from "@/infrastructure/chain/stock-market";
import { STRATEGY_FUND_BYTECODE } from "@/infrastructure/chain/strategy-fund.bytecode";

import type { Call } from "./call";
import type { InvestMarket } from "./invest.constants";
import { throughMaker } from "./make-through-maker";
import type { PlanFundRequest } from "./invest.schema";
import {
  notCarried,
  setupsOf,
  vaultMoreRules,
  vaultRules,
  vaultStocks,
} from "./vault-terms";

// The one transaction that makes the fund, from the person's wallet, which makes them its manager
export async function planFund(
  client: InvestClient,
  chain: StockChain,
  market: InvestMarket,
  record: StrategyRecord,
  { symbol, wallet }: Pick<PlanFundRequest, "symbol" | "wallet">
) {
  const stocks = vaultStocks(record);
  // A fund has no one person whose OK a buy would be, so asking first is not held to, and the manager is told
  const asked = vaultRules(record.rules, stocks.length);
  const rules = { ...asked, approvalRequired: false };
  const moreRules = vaultMoreRules(record.rules, stocks);
  const dropped = asked.approvalRequired ? [RULE_TYPE.approval] : [];
  const setups = await setupsOf(client, chain, market, stocks);
  const made = throughMaker(market, {
    functionName: "makeFund",
    abi: strategyFundAbi,
    bytecode: STRATEGY_FUND_BYTECODE,
    args: [
      wallet as Address,
      record.name,
      symbol,
      market.callbackProxy,
      TEST_MARKET.usdc,
      market.keeper,
      rules,
      setups,
      moreRules,
    ],
    details: {
      ref: record.id,
      name: record.name,
      symbol,
      stocks,
      rules: record.rules,
    },
  });
  const calls: Call[] = [{ label: "Publish the fund", ...made }];
  return {
    chainId: TRADE_CHAIN.id,
    calls,
    stocks,
    mostUsdc: Number(rules.budget) / 10 ** USDC_DECIMALS,
    notCarried: [...dropped, ...notCarried(record.rules, stocks)],
  };
}
