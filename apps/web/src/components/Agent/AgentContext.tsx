"use client";

import { createContext, useContext } from "react";

type AgentContextValue = {
  send: (message: string) => void;
  // Puts new words in place of an earlier message, which is only there while a kept conversation has nothing being answered
  edit?: (messageId: string, text: string) => void;
  // Confirms or cancels a step the agent proposed, which is only there when the conversation is the one kept for a strategy
  decide?: (messageId: string, decision: "confirm" | "cancel") => void;
  // The strategy the conversation is kept for, which a trade card in it trades
  strategyId?: string;
  // Keeps an answer in the strategy's research notebook, which only a kept conversation has
  addToResearch?: (note: string) => Promise<void>;
};

export const AgentContext = createContext<AgentContextValue>({
  send: () => {},
});

export const useAgent = () => useContext(AgentContext);
