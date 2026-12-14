import type { MarketPast } from "@/features/playbook/read-shares";
import type { StockChain } from "@/infrastructure/chain/stock-market";
import { TRADE_ACTION } from "@/features/money/trade.constants";
import type { StrategyService } from "@/features/strategies/lifecycle/strategy-lifecycle";

import { type ListStocks, type PlanRequest, planTrade } from "./plan";
import { planRebalanceTrade } from "./plan-rebalance";

/// What anything the wallet is asked to do would do, and the transactions it has to send: a buy, a sale, closing, or a rebalance
export function planWalletAction(
  service: StrategyService,
  chain: StockChain,
  ownerId: string,
  id: string,
  request: PlanRequest,
  now?: Date,
  listed?: ListStocks,
  past?: MarketPast
) {
  if (request.action === TRADE_ACTION.rebalance)
    return planRebalanceTrade(
      service,
      chain,
      ownerId,
      id,
      request,
      now,
      listed,
      past
    );
  return planTrade(service, chain, ownerId, id, request, now, listed);
}
