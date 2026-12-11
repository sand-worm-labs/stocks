import { call } from "@/lib/strategies/client";
import type { AgentMessage, AgentThread, Answer } from "@/types/agent";

// The conversation with the agent about one strategy, kept by the API for the signed-in person. The browser calls it as them, with the
// session cookie, on this origin.
const toAgentUrl = (strategyId: string) =>
  `/api/strategies/${encodeURIComponent(strategyId)}/agent`;

export const loadThread = (strategyId: string) =>
  call<AgentThread>(toAgentUrl(strategyId), "GET");

// The person's message as it was kept, and the agent's answer to it. `superseded` are steps it had asked to confirm that this answer takes
// off the table.
// The model the person chose goes with every message, as it is kept on this device. `replaces` is the message an edit takes the place of.
export const sendMessage = (
  strategyId: string,
  text: string,
  model: string,
  replaces?: string
) =>
  call<{
    messages: AgentMessage[];
    superseded: string[];
    // The person's AI credit is used up, which is why this wasn't answered
    isOutOfCredit?: boolean;
  }>(`${toAgentUrl(strategyId)}/messages`, "POST", { text, model, replaces });

// Gives up the answer being worked on. The message that asked for it then comes back saying it was stopped.
export const stopAnswer = (strategyId: string) =>
  call<{ stopped: boolean }>(`${toAgentUrl(strategyId)}/stop`, "POST");

// The step's own message as it stands now, and the agent's answer when there is one
export const decideStep = (
  strategyId: string,
  messageId: string,
  decision: "confirm" | "cancel"
) =>
  call<{ messages: AgentMessage[] }>(
    `${toAgentUrl(strategyId)}/messages/${encodeURIComponent(messageId)}`,
    "POST",
    {
      decision,
    }
  );

// Keeps an answer in the strategy's research notebook
export const addResearchNote = (strategyId: string, note: string) =>
  call<{ notebookUrl: string; isAlreadyAdded: boolean }>(
    `${toAgentUrl(strategyId)}/research-notes`,
    "POST",
    { note }
  );

// What the person picked on a card of questions; none closes it with nothing set
export const answerQuestions = (
  strategyId: string,
  messageId: string,
  answers: Answer[]
) =>
  call<{ messages: AgentMessage[] }>(
    `${toAgentUrl(strategyId)}/questions/${encodeURIComponent(messageId)}`,
    "POST",
    { answers }
  );
