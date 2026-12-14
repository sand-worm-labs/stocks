import type { BacktestLine } from "@/types/versions";

/// Whether the rules being tested already have a finished backtest to fall back on
export function hasEarlierResult(lines: BacktestLine[]) {
  const shown = lines.find(line => line.isShown);
  return lines.some(
    line => line.state === "ready" && line.version === shown?.version
  );
}
