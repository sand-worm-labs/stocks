import { getUniverse } from "@/features/strategies/design/universe";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

type Side = { id: string; name: string; verdict?: string };

// A revision set beside the strategy it was made from: what each one's research found, number by number, and which stocks came and went. The
// numbers are the ones the research printed, as it printed them, so nothing here is worked out again.
export function compareRevision(
  revision: StrategyRecord,
  base: StrategyRecord
) {
  const was = base.research?.result;
  const now = revision.research?.result;
  if (!now)
    return {
      ready: false as const,
      reason: "The revision's research isn't done yet",
    };
  if (!was)
    return {
      ready: false as const,
      reason: "The strategy it was made from has no research to compare with",
    };

  const before = new Map(was.metrics.map(({ label, value }) => [label, value]));
  const labels = [
    ...new Set([...was.metrics, ...now.metrics].map(({ label }) => label)),
  ];
  const after = new Map(now.metrics.map(({ label, value }) => [label, value]));
  const metrics = labels.map(label => ({
    label,
    before: before.get(label),
    after: after.get(label),
  }));

  const stocksBefore = getUniverse(base.strategy);
  const stocksAfter = getUniverse(revision.strategy);
  const toSide = (record: StrategyRecord, verdict?: string): Side => ({
    id: record.id,
    name: record.name,
    verdict,
  });

  return {
    ready: true as const,
    before: toSide(base, was.verdict?.label),
    after: toSide(revision, now.verdict?.label),
    metrics,
    stocks: {
      removed: stocksBefore.filter(symbol => !stocksAfter.includes(symbol)),
      added: stocksAfter.filter(symbol => !stocksBefore.includes(symbol)),
    },
    // Said with the numbers so it can't be left out when they are repeated: a revision made after seeing results looks better for having been
    // made that way
    caution: revision.basedOn?.afterResults
      ? "This change was made after seeing the earlier results, so a better number here is partly hindsight. It doesn't show the change will help."
      : undefined,
    isExample: Boolean(was.isExample || now.isExample),
  };
}
