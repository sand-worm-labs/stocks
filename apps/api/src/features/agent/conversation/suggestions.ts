import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { SUGGESTIONS } from "./conversation.constants";

/// What the person can ask right now, for the chips above the box and the hints in it. Only things the agent really does at this point.
export function suggestionsOf(record: StrategyRecord): string[] {
  if (record.status === "unbuildable") return [];
  if (record.status === "closed") return [...SUGGESTIONS.closed];
  if (record.status === "draft")
    return [
      ...(record.stage === "ready"
        ? SUGGESTIONS.draftReady
        : SUGGESTIONS.draftResearching),
    ];
  return [...SUGGESTIONS.trading];
}
