import type { TradingDays } from "@/lib/rules/trading-days";
import type { Condition } from "@/types/strategy";
import {
  CONDITION_MODE,
  RULE_KIND,
  RULE_STATE,
  RULE_TYPE,
} from "@/constants/rules";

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
    | typeof RULE_TYPE.schedule;
  limit?: number;
  pause?: number;
  mode?: typeof CONDITION_MODE.never | typeof CONDITION_MODE.only;
  condition?: Condition;
  schedule?: TradingDays;
  state: typeof RULE_STATE.holds | typeof RULE_STATE.broken;
  detail?: string;
};

export type StrategyRow = { label: string; term?: string; value: string };
