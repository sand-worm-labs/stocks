"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useSendQueue } from "@/hooks/use-send-queue";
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
  listBefore,
  LOCAL_PREFIX,
  mergeThread,
  withMessage,
  withProposalStatus,
} from "@/lib/agent/thread";
import { notifyThreadChanged, watchThread } from "@/lib/agent/watch-thread";
import { getErrorMessage } from "@/lib/strategies/client";
import type { AgentMessage, Answer } from "@/types/agent";

export type ThreadState = "loading" | "ready" | "failed";

const FOLLOW_MS = 3000;

const createMessage = (
  id: string,
  from: AgentMessage["from"],
  text: string
): AgentMessage => ({
  id: `${LOCAL_PREFIX}${id}`,
  from,
  blocks: [{ type: "text", text }],
});

const createErrorMessage = (id: string, text: string): AgentMessage => ({
  id: `${LOCAL_PREFIX}error-${id}`,
  from: "agent",
  blocks: [{ type: "error", text }],
});

// The conversation about one strategy, kept by the API for the signed-in person: loaded when the page opens, added to as they talk, and
// looked at again whenever they come back to the tab, so it is the same on every page, tab and device.
export function useAgentThread(strategyId: string) {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [state, setState] = useState<ThreadState>("loading");
  const {
    queued,
    isSending: thinking,
    add,
    remove: unqueue,
    clear: clearQueue,
  } = useSendQueue();
  const [model] = useAgentModel();
  const [isOutOfCredit, setIsOutOfCredit] = useState(false);
  // The API is at work on the strategy: a message that waited its turn, a backtest, or an answer whose request this page no longer holds
  const [isWorking, setIsWorking] = useState(false);
  const count = useRef(0);
  const isBusy = useRef(false);

  const load = useCallback(async () => {
    try {
      const thread = await loadThread(strategyId);
      setMessages(shown => mergeThread(shown, thread.messages));
      setSuggestions(thread.suggestions);
      setIsWorking(thread.isWorking ?? false);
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
      watchThread(strategyId, (kept, _others, isAtWork) => {
        setIsWorking(isAtWork);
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

  const deliver = useCallback(
    async (text: string, chosenModel: string, replaces?: string) => {
      const id = String(++count.current);
      const asked = createMessage(`you-${id}`, "user", text);
      isBusy.current = true;
      setMessages(shown => [
        ...(replaces ? listBefore(shown, replaces) : shown),
        asked,
      ]);
      setSuggestions([]);
      try {
        const answered = await sendMessage(
          strategyId,
          text,
          chosenModel,
          replaces
        );
        const { messages: kept, superseded } = answered;
        if (answered.isOutOfCredit) setIsOutOfCredit(true);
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
        // The agent's steps are kept in the conversation as it works, so they are read back with its answer. Waited for, so the
        // next message in the queue isn't on screen twice.
        await load();
      } catch (error) {
        setMessages(shown => [
          ...shown,
          createErrorMessage(
            id,
            `I couldn't answer that. ${getErrorMessage(error)}`
          ),
        ]);
        // An edit that didn't get through may have left what it replaced, which is then shown again
        if (replaces) await load();
      } finally {
        isBusy.current = false;
      }
    },
    [strategyId, load]
  );

  // The model is the one chosen when the message was sent, not when its turn comes
  const send = useCallback(
    (text: string) => add(text, together => deliver(together, model)),
    [add, deliver, model]
  );

  // Only offered while nothing is being answered, so it is never joined with a message waiting its turn
  const edit = useCallback(
    (messageId: string, text: string) =>
      add(text, together => deliver(together, model, messageId)),
    [add, deliver, model]
  );

  // What is waiting is dropped, and the message being answered comes back saying it was stopped. If the stop doesn't get through,
  // the button is still there.
  // Everything the API is doing for the strategy is stopped too, not only what this page sent, so it is read again straight after
  const stop = useCallback(() => {
    clearQueue();
    void stopAnswer(strategyId)
      .then(notifyThreadChanged)
      .catch(() => undefined);
  }, [strategyId, clearQueue]);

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
          createErrorMessage(String(++count.current), getErrorMessage(error)),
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

  const closeOutOfCredit = useCallback(() => setIsOutOfCredit(false), []);

  return {
    isOutOfCredit,
    closeOutOfCredit,
    messages,
    suggestions,
    state,
    // Its own message on the way, or anything the API is still doing for the strategy: either can be stopped
    thinking: thinking || isWorking,
    queued,
    unqueue,
    send,
    edit,
    stop,
    decide,
    answer,
    retry: load,
  };
}
