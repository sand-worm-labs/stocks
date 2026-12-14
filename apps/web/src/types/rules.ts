import {
  CONDITION_MODE,
  RULE_KIND,
  RULE_STATE,
  RULE_TYPE,
} from "@/constants/rules";
import type { MethodRule } from "@/lib/rules/method-words";
import type { TradeRule } from "@/lib/rules/trade-words";
import type { TradingDays } from "@/lib/rules/trading-days";
import type { Condition } from "@/types/strategy";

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
  // A rule about one side of a trade, kept whole
  trade?: TradeRule;
  // The same for how the stocks are picked and the money split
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
