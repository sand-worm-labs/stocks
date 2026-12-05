import type {
  Comparison,
  Condition,
  Indicator,
  Node,
} from "@/features/strategies/types/strategy.types";

// Figures read as percentages: what is a fraction of a price rather than a price, or a score
export const FRACTIONS = new Set<Indicator["kind"]>([
  "return",
  "sma-return",
  "drawdown",
  "volatility",
]);

const formatShortNumber = (value: number) => String(Number(value.toFixed(1)));

function describeIndicator(indicator: Indicator): string {
  switch (indicator.kind) {
    case "price":
      return "price";
    case "sma":
      return `${indicator.days}-day average price`;
    case "ema":
      return `${indicator.days}-day weighted average price`;
    case "sma-return":
      return `${indicator.days}-day average daily move`;
    case "return":
      return `${indicator.days}-day return`;
    case "rsi":
      return `${indicator.days}-day RSI`;
    case "volatility":
      return `${indicator.days}-day volatility`;
    case "std-price":
      return `${indicator.days}-day price spread`;
    case "drawdown":
      return `${indicator.days}-day worst fall`;
  }
}

// What a reading is compared with: a number, or another reading of the same stock or of another
function describeOtherSide({ left, right }: Comparison) {
  if ("value" in right) {
    if (!FRACTIONS.has(left.indicator.kind)) return String(right.value);
    return `${formatShortNumber(right.value * 100)}%`;
  }
  const reading = describeIndicator(right.indicator);
  if (right.symbol === left.symbol) return `its own ${reading}`;
  return `${right.symbol}'s ${reading}`;
}

function describeComparison(comparison: Comparison) {
  const { left, op } = comparison;
  const subject = `${left.symbol}'s ${describeIndicator(left.indicator)}`;
  const verb = op === ">" ? "is above" : "is below";
  return `${subject} ${verb} ${describeOtherSide(comparison)}`;
}

export function describeCondition(condition: Condition): string {
  if ("all" in condition)
    return condition.all
      .map(part =>
        "any" in part ? `(${describeCondition(part)})` : describeCondition(part)
      )
      .join(" and ");
  if ("any" in condition)
    return condition.any
      .map(part =>
        "all" in part ? `(${describeCondition(part)})` : describeCondition(part)
      )
      .join(" or ");
  return describeComparison(condition);
}

function listConditionIndicators(condition: Condition): Indicator[] {
  if ("all" in condition) return condition.all.flatMap(listConditionIndicators);
  if ("any" in condition) return condition.any.flatMap(listConditionIndicators);
  const { left, right } = condition;
  const compared = "symbol" in right ? [right.indicator] : [];
  return [left.indicator, ...compared];
}

const listNodeIndicators = (node: Node): Indicator[] => {
  switch (node.type) {
    case "group":
      return node.children.flatMap(({ node: child }) =>
        listNodeIndicators(child)
      );
    case "if":
      return [
        ...listConditionIndicators(node.condition),
        ...listNodeIndicators(node.then),
        ...listNodeIndicators(node.else),
      ];
    case "filter":
      return [node.by];
    case "rebalance":
      return listNodeIndicators(node.child);
    default:
      return [];
  }
};
