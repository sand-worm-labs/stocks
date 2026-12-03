import type { Reply } from "@/features/agent/types/agent-message.types";
import {
  type Answers,
  missingFields,
} from "@/features/strategies/brief/follow-up";
import { FIELD_LABEL } from "@/features/agent/questions/question.constants";
import { symbolsOf } from "@/features/strategies/language/evaluate";
import { describeRule } from "@/features/strategies/rules/spec";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { TEXT } from "./conversation.constants";
import { reply, say } from "./replies";

const described = ({ rules, goal, horizon }: Answers, stocks: string[]) => [
  ...(stocks.length ? [TEXT.filled.stocks(stocks.join(", "))] : []),
  ...rules.map(describeRule),
  ...(goal ? [TEXT.filled.goal(goal)] : []),
  ...(horizon ? [TEXT.filled.horizon(horizon)] : []),
];

/// What the person picked on a card of questions, as their own message
export const answeredText = (answers: Answers) =>
  described(answers, answers.include ?? []).join(" · ") ||
  TEXT.filled.alreadySet;

// What was just set, then what is still to choose. The questions themselves stay on their card.
export function filledReply(answers: Answers, record: StrategyRecord): Reply {
  const stocks = answers.include ? symbolsOf(record.strategy.root) : [];
  const set = described(answers, stocks);
  const said = set.length
    ? TEXT.filled.set(set.join(", "))
    : TEXT.filled.alreadySet;
  const missing = missingFields(record).map(field => FIELD_LABEL[field]);
  if (!missing.length) return reply(say(said));
  return reply(say(said), say(TEXT.filled.stillToChoose(missing.join(", "))));
}
