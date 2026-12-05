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

function describeComparison({ left, op, right }: Comparison) {
  const subject = `${left.symbol}'s ${describeIndicator(left.indicator)}`;
  const verb = op === ">" ? "is above" : "is below";
  const object =
    "value" in right
      ? FRACTIONS.has(left.indicator.kind)
        ? `${formatShortNumber(right.value * 100)}%`
        : String(right.value)
      : right.symbol === left.symbol
        ? `its own ${describeIndicator(right.indicator)}`
        : `${right.symbol}'s ${describeIndicator(right.indicator)}`;
  return `${subject} ${verb} ${object}`;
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

const listConditionIndicators = (condition: Condition): Indicator[] =>
  "all" in condition
    ? condition.all.flatMap(listConditionIndicators)
    : "any" in condition
      ? condition.any.flatMap(listConditionIndicators)
      : [
          condition.left.indicator,
          ...("symbol" in condition.right ? [condition.right.indicator] : []),
        ];

const listNodeIndicators = (node: Node): Indicator[] => {
  switch (node.type) {
    case "group":
      return node.children.flatMap(({ node: child }) => listNodeIndicators(child));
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
