import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

// A strategy's versions: one for each set of rules and stocks that was researched. A change after research starts the next one, so
// a backtest, report or source found for the old rules is kept with them and never read as being about the new ones.

export const FIRST_VERSION = 1;

type Versioned = Pick<StrategyRecord, "version" | "latestVersion">;

/// The version a strategy is on, 1 for one kept before there were versions
export const versionOf = ({ version }: Pick<StrategyRecord, "version">) =>
  version ?? FIRST_VERSION;

const latestVersionOf = (record: Versioned) =>
  Math.max(record.latestVersion ?? FIRST_VERSION, versionOf(record));

// Only something found is worth a version of its own: rules changed before any research are the same version, edited
const hasFindings = ({
  research,
  report,
}: Pick<StrategyRecord, "research" | "report">) => Boolean(research || report);

/// The version a change of rules or stocks leaves the strategy on. A new one always comes after the newest, so going back to v1 and
/// changing it makes v3, not a second v2.
export function nextVersionOf(
  record: Versioned & Pick<StrategyRecord, "research" | "report">
) {
  if (!hasFindings(record)) return versionOf(record);
  return latestVersionOf(record) + 1;
}

/// The version a change started, when it started one: the earlier version keeps its research, backtest and report
export const findNewVersion = (
  before: Pick<StrategyRecord, "version">,
  after: Pick<StrategyRecord, "version">
) => (versionOf(after) > versionOf(before) ? versionOf(after) : undefined);
