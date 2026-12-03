import type { Reply } from "@/features/agent/types/agent-message.types";
import {
  type Answers,
  followUpQuestion,
} from "@/features/strategies/brief/follow-up";
import { symbolsOf } from "@/features/strategies/language/evaluate";
import { describeRule } from "@/features/strategies/rules/spec";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { TEXT } from "./conversation.constants";
import { reply, say } from "./replies";

// What was just set from the person's words, then what is still missing, or that they can confirm
export function filledReply(
  { rules, goal, horizon, include }: Answers,
  record: StrategyRecord
): Reply {
  const stocks = include ? symbolsOf(record.strategy.root) : [];
  const set = [
    ...(stocks.length ? [TEXT.filled.stocks(stocks.join(", "))] : []),
    ...rules.map(describeRule),
    ...(goal ? [TEXT.filled.goal(goal)] : []),
    ...(horizon ? [TEXT.filled.horizon(horizon)] : []),
  ];
  // With nothing left to ask, the summary follows as a message of its own
  const next = followUpQuestion(record);
  return reply(
    say(TEXT.filled.set(set.join(", "))),
    ...(next ? [say(next)] : [])
  );
}
