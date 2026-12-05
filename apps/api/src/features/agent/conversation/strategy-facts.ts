import { formatAmount, formatPercent } from "@/common/utils/format";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

export const formatUsdc = (amount: number) => `${formatAmount(amount)} USDC`;

/// "up 1.2%", "down 0.5%", or "level" when it has not moved
export function describeMovement(change: number) {
  if (Math.abs(change) < 0.0005) return "level";
  return `${change > 0 ? "up" : "down"} ${formatPercent(Math.abs(change))}`;
}

/// The largest share of the strategy one stock may be, from its rules
export const capOf = ({ rules }: StrategyRecord) =>
  rules.find(rule => rule.type === RULE_TYPE.maxWeight)?.limit;
