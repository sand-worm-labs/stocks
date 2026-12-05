import type { Fact, Reply } from "@/features/agent/types/agent-message.types";
import { isMissingSettings } from "@/features/strategies/brief/follow-up";
import { listSymbols } from "@/features/strategies/language/evaluate";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { LABEL, TEXT } from "./conversation.constants";
import { reply, say } from "./replies";

/// Whether a draft has everything the person had to choose, so all that is left is to start the research
export const isReadyForResearch = (record: StrategyRecord) =>
  record.status === "draft" &&
  record.stage === "rules" &&
  !isMissingSettings(record);

// The last message before the research: what the strategy is, as filled in from the conversation, and how to start. The rules are in the
// diagram, so they are not written out here.
export function buildSummaryReply(record: StrategyRecord): Reply {
  const stocks: Fact = {
    label: LABEL.stocks,
    value: listSymbols(record.strategy.root).join(", "),
  };

  return reply(say(TEXT.filled.ready), {
    type: "facts",
    title: LABEL.strategy,
    rows: [...record.summary, stocks],
  });
}
