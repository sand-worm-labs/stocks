import { listSymbols } from "@/features/strategies/language/evaluate";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { MESSAGES_TO_DEPLOY } from "../agent.constants";

const IS_READY =
  "It is ready to deploy: nothing is bought until they confirm the buy card and sign in their wallet. Unless they have said no or not yet, make the card with propose_trade (action buy) and say in one sentence that it is waiting for them.";

// Only the person can choose what is missing, so it is asked for and never filled in for them
function describeAsking(messageNumber: number) {
  if (messageNumber < MESSAGES_TO_DEPLOY)
    return "Ask in one question for everything still missing before it can be deployed.";
  return "It should be ready to deploy by now: ask only for the budget and stocks it still lacks, and once it has both make it ready with buy_without_research. Leave this if they have said no or not yet.";
}

function describeOffering(messageNumber: number) {
  if (messageNumber < MESSAGES_TO_DEPLOY)
    return "It has what deploying needs: answer them, then offer in one sentence to make it ready to buy now. Call buy_without_research only when they say yes.";
  if (messageNumber === MESSAGES_TO_DEPLOY)
    return "Call buy_without_research and then propose_trade (action buy) now, and tell them the buy is waiting for their confirm, with one sentence suggesting a backtest first. Don't if anywhere in this chat they said no, not yet, or that they want research or a backtest first.";
  // Pushed once: a refusal can be older than the part of the chat the model is given
  return "Don't push deploying again. Make it ready with buy_without_research only if they ask, or have just given what you asked for to deploy it.";
}

// A budget and a stock are all that buying needs; the other settings can wait
const canBeBought = (record: StrategyRecord) =>
  record.rules.some(rule => rule.type === RULE_TYPE.budget) &&
  listSymbols(record.strategy.root).length > 0;

/// Where the chat is on the way to deploying, told to the model with the message it is answering. `messageNumber` counts the person's
/// messages, this one included. Empty once there is nothing to deploy: it has traded, or its backtest is running.
export function deployPaceWords(record: StrategyRecord, messageNumber: number) {
  if (record.status !== "draft") return "";
  if (record.stage !== "rules" && record.stage !== "ready") return "";

  const count = `This is their message ${messageNumber}; they should be able to deploy by message ${MESSAGES_TO_DEPLOY}.`;
  if (record.stage === "ready") return `${count} ${IS_READY}`;

  const next = canBeBought(record)
    ? describeOffering(messageNumber)
    : describeAsking(messageNumber);
  return `${count} ${next}`;
}
