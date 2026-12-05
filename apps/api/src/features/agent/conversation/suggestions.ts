import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { MOST_SUGGESTIONS, SUGGESTION_MAX_LENGTH } from "../agent.constants";
import type { Suggestions } from "../types/agent-message.types";
import { SUGGESTIONS } from "./conversation.constants";

/// Where a strategy has got to, as the replies offered at that point are filed under
export const toStageKey = ({ status, stage }: StrategyRecord) =>
  `${status}:${stage ?? ""}`;

/// What a model sent that is fit to be a button
export function keepUsableSuggestions(written: string[]) {
  const trimmed = written.map(each => each.trim());
  const usable = trimmed.filter(
    each => each.length > 0 && each.length <= SUGGESTION_MAX_LENGTH
  );
  return [...new Set(usable)].slice(0, MOST_SUGGESTIONS);
}

// What stands in when no model wrote the last message: only things the app's own rules answer at that point
function getBuiltInSuggestions(record: StrategyRecord): string[] {
  if (record.status === "closed") return [...SUGGESTIONS.closed];
  if (record.status !== "draft") return [...SUGGESTIONS.trading];
  // The rules being looked over are all on the screen, so there is nothing to ask for
  if (record.stage === "rules") return [];
  if (record.stage === "ready") return [...SUGGESTIONS.draftReady];
  return [...SUGGESTIONS.draftResearching];
}

/// What the person can say next, for the chips above the box and the hints in it. `offered` is what the last message of the chat
/// carries: a model's own replies, which may be none.
export function getSuggestions(
  record: StrategyRecord,
  offered?: Suggestions | null
): string[] {
  if (record.status === "unbuildable") return [];
  if (offered && offered.stage === toStageKey(record)) return offered.items;
  return getBuiltInSuggestions(record);
}
