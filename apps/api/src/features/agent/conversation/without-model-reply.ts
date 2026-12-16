import type {
  ErrorFix,
  Reply,
} from "@/features/agent/types/agent-message.types";

import { toErrorBlock, reply } from "./replies";
import type { Intent } from "./understand";
import { READ_INTENTS, QUESTION } from "./understand.constants";

// Why the model gave no answer, in the words for when nothing else can be said and for when the rules can, and what puts it right
export type WhyNoModel = {
  unanswered: string;
  answeredByRules: string;
  fix?: ErrorFix;
};

/// What is said when there is no answer from the model: why, then what the rules know if the message only asked about
/// the strategy, or how to confirm it. Anything else is left unanswered, as matching words would pass for the model
/// having understood.
export function withoutModelReply(
  why: WhyNoModel,
  intent: Intent,
  message: string,
  answerFromRules: () => Reply
): Reply {
  const isOnlyAsking =
    READ_INTENTS.includes(intent.kind) && QUESTION.test(message);
  const canStillAnswer = isOnlyAsking || intent.kind === "confirm";
  if (!canStillAnswer) return reply(toErrorBlock(why.unanswered, why.fix));

  const { blocks } = answerFromRules();
  return reply(toErrorBlock(why.answeredByRules, why.fix), ...blocks);
}
