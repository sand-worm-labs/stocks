import { listSymbols } from "@/features/strategies/language/evaluate";
import { describeRule } from "@/features/strategies/rules/spec";
import { versionOf } from "@/features/strategies/lifecycle/versions";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

// Which version it is on, and that the ones before are kept, so the agent builds on them instead of starting over
function describeVersion(record: StrategyRecord) {
  const version = versionOf(record);
  const latest = Math.max(record.latestVersion ?? version, version);
  if (latest === 1) return "It is on version 1.";
  return `It is on version ${version} of ${latest}; every other version is kept whole (list_versions).`;
}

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
  return `${describeStage(record)} ${describeVersion(record)} Stocks: ${stocks}. Rules: ${rules}.`;
}
