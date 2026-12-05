import { listSymbols } from "@/features/strategies/language/evaluate";
import { describeRule } from "@/features/strategies/rules/spec";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

function describeStage({ status, stage }: StrategyRecord) {
  if (status !== "draft") return `it is ${status}.`;
  if (stage === "rules")
    return "its rules are NOT confirmed yet, so they and its stocks can still be changed.";
  if (stage === "researching")
    return "its rules are confirmed and its backtest is running.";
  return `it is a draft at the "${stage}" stage.`;
}

/// The strategy in a few plain words, told to the model with every message so it never has to guess where things stand
export function describeStanding(record: StrategyRecord) {
  const stocks = listSymbols(record.strategy.root).join(", ") || "none";
  const rules = record.rules.map(describeRule).join("; ") || "none";
  return `${describeStage(record)} Stocks: ${stocks}. Rules: ${rules}.`;
}
