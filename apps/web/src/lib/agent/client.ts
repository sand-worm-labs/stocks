import { call } from "@/lib/strategies/client"
import type { AgentMessage, AgentThread } from "@/types/agent"

// The conversation with the agent about one strategy, kept by the API for the signed-in person. The browser calls it as them, with the
// session cookie, on this origin.
const addressOf = (strategyId: string) => `/api/strategies/${encodeURIComponent(strategyId)}/agent`

export const loadThread = (strategyId: string) => call<AgentThread>(addressOf(strategyId), "GET")

// The person's message as it was kept, and the agent's answer to it. `superseded` are steps it had asked to confirm that this answer takes
// off the table.
// The model the person chose goes with every message, as it is kept on this device
// `isIdea` is for the idea the strategy was made from, which the chat holds already: the agent answers it, and it is not added again
export const sendMessage = (strategyId: string, text: string, model: string, isIdea = false) =>
  call<{ messages: AgentMessage[]; superseded: string[] }>(`${addressOf(strategyId)}/messages`, "POST", { text, model, isIdea })

// The step's own message as it stands now, and the agent's answer when there is one
export const decideStep = (strategyId: string, messageId: string, decision: "confirm" | "cancel") =>
  call<{ messages: AgentMessage[] }>(`${addressOf(strategyId)}/messages/${encodeURIComponent(messageId)}`, "POST", { decision })
