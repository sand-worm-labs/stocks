"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  answerQuestions,
  decideStep,
  loadThread,
  sendMessage,
  stopAnswer,
} from "@/lib/agent/client";
import { useAgentModel } from "@/lib/agent/model";
import {
  hasRunningWork,
  LOCAL_PREFIX,
  mergeThread,
  withMessage,
  withProposalStatus,
} from "@/lib/agent/thread";
import { watchThread } from "@/lib/agent/watch-thread";
import { errorMessage } from "@/lib/strategies/client";
import type { AgentMessage, Answer } from "@/types/agent";

export type ThreadState = "loading" | "ready" | "failed";

const FOLLOW_MS = 3000;

const said = (
  id: string,
  from: AgentMessage["from"],
  text: string
): AgentMessage => ({
  id: `${LOCAL_PREFIX}${id}`,
  from,
  blocks: [{ type: "text", text }],
});

// The conversation about one strategy, kept by the API for the signed-in person: loaded when the page opens, added to as they talk, and
// looked at again whenever they come back to the tab, so it is the same on every page, tab and device.
export function useAgentThread(strategyId: string) {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [state, setState] = useState<ThreadState>("loading");
  const [thinking, setThinking] = useState(false);
  const [model] = useAgentModel();
  const count = useRef(0);
  const isBusy = useRef(false);

  const load = useCallback(async () => {
    try {
      const thread = await loadThread(strategyId);
      setMessages(shown => mergeThread(shown, thread.messages));
      setSuggestions(thread.suggestions);
      setState("ready");
    } catch {
      setState(current => (current === "ready" ? current : "failed"));
    }
  }, [strategyId]);

  useEffect(() => {
    void load();
    const lookAgain = () => {
      if (document.visibilityState === "visible" && !isBusy.current)
        void load();
    };
    document.addEventListener("visibilitychange", lookAgain);
    return () => document.removeEventListener("visibilitychange", lookAgain);
  }, [load]);

  // What an agent outside the app does is added to the conversation too, so it shows without the person leaving and coming back
  useEffect(
    () =>
      watchThread(strategyId, kept => {
        if (!isBusy.current) setMessages(shown => mergeThread(shown, kept));
      }),
    [strategyId]
  );

  // While Sandworm's agent is at work its steps are kept in the conversation as it goes, so it is looked at again every few seconds to follow it
  const isAgentWorking = hasRunningWork(messages);
  useEffect(() => {
    if (!isAgentWorking) return;
    const timer = setInterval(() => {
      if (!isBusy.current) void load();
    }, FOLLOW_MS);
    return () => clearInterval(timer);
  }, [isAgentWorking, load]);

  // While the app's agent works on an answer, the steps it has taken so far are read, so its research is followed as it happens. Only the
  // agent's own messages are taken, as the person's is already on screen.
  useEffect(() => {
    if (!thinking) return;
    const timer = setInterval(async () => {
      const thread = await loadThread(strategyId).catch(() => undefined);
      const work = thread?.messages.filter(({ blocks }) =>
        blocks.some(({ type }) => type === "tool-run")
      );
      if (work) setMessages(shown => work.reduce(withMessage, shown));
    }, FOLLOW_MS);
    return () => clearInterval(timer);
  }, [thinking, strategyId]);

  const send = useCallback(
    async (text: string) => {
      const id = String(++count.current);
      const asked = said(`you-${id}`, "user", text);
      isBusy.current = true;
      setMessages(shown => [...shown, asked]);
      setSuggestions([]);
      setThinking(true);
      try {
        const { messages: kept, superseded } = await sendMessage(
          strategyId,
          text,
          model
        );
        setMessages(shown => {
          const withoutAsked = shown.filter(
            ({ id: each }) => each !== asked.id
          );
          const older = superseded.reduce(
            (all, each) => withProposalStatus(all, each, "cancelled"),
            withoutAsked
          );
          return kept.reduce(withMessage, older);
        });
        // The agent's steps are kept in the conversation as it works, so they are read back with its answer
        void load();
      } catch (error) {
        setMessages(shown => [
          ...shown,
          said(
            `error-${id}`,
            "agent",
            `I couldn't answer that. ${errorMessage(error)}`
          ),
        ]);
      } finally {
        isBusy.current = false;
        setThinking(false);
      }
    },
    [strategyId, model, load]
  );

  // The message being answered then comes back saying it was stopped. If the stop doesn't get through, the button is still there.
  const stop = useCallback(() => {
    void stopAnswer(strategyId).catch(() => undefined);
  }, [strategyId]);

  const decide = useCallback(
    async (messageId: string, decision: "confirm" | "cancel") => {
      isBusy.current = true;
      setMessages(shown =>
        withProposalStatus(
          shown,
          messageId,
          decision === "confirm" ? "working" : "cancelled"
        )
      );
      try {
        const { messages: kept } = await decideStep(
          strategyId,
          messageId,
          decision
        );
        setMessages(shown => kept.reduce(withMessage, shown));
        void load();
      } catch (error) {
        setMessages(shown => [
          ...withProposalStatus(shown, messageId, "failed"),
          said(`error-${++count.current}`, "agent", errorMessage(error)),
        ]);
      } finally {
        isBusy.current = false;
      }
    },
    [strategyId, load]
  );

  // What was picked on a card of questions. A failure is thrown, so the card can say it and keep the picks.
  const answer = useCallback(
    async (messageId: string, answers: Answer[]) => {
      isBusy.current = true;
      try {
        const { messages: kept } = await answerQuestions(
          strategyId,
          messageId,
          answers
        );
        setMessages(shown => kept.reduce(withMessage, shown));
        void load();
      } catch (error) {
        // The card may have been closed from elsewhere, so the conversation is read again
        void load();
        throw error;
      } finally {
        isBusy.current = false;
      }
    },
    [strategyId, load]
  );

  return {
    messages,
    suggestions,
    state,
    thinking,
    send,
    stop,
    decide,
    answer,
    retry: load,
  };
}
