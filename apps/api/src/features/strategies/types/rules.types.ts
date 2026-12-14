import type { MethodRule } from "@/features/strategies/rules/method-rules";
import type { TradeRule } from "@/features/strategies/rules/trade-rules";
import type { TradingDays } from "@/features/strategies/rules/trading-days";
import type { Condition } from "./strategy.types";
import {
  CONDITION_MODE,
  RULE_KIND,
  RULE_STATE,
  RULE_TYPE,
} from "@/features/strategies/rules/rules.constants";

export type Rule = {
  id: number;
  label: string;
  kind?:
    | typeof RULE_TYPE.budget
    | typeof RULE_TYPE.maxWeight
    | typeof RULE_KIND.liquidity
    | typeof RULE_TYPE.approval
    | typeof RULE_TYPE.condition
    | typeof RULE_TYPE.stopLoss
    | typeof RULE_TYPE.takeProfit
    | typeof RULE_TYPE.portfolioStop
    | typeof RULE_TYPE.schedule
    | TradeRule["type"]
    | MethodRule["type"];
  trade?: TradeRule;
  method?: MethodRule;
  limit?: number;
  pause?: number;
  mode?: typeof CONDITION_MODE.never | typeof CONDITION_MODE.only;
  condition?: Condition;
  schedule?: TradingDays;
  state: typeof RULE_STATE.holds | typeof RULE_STATE.broken;
  detail?: string;
};

export type StrategyRow = { label: string; term?: string; value: string };
