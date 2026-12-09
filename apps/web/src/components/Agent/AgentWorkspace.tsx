"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PiArrowDown } from "react-icons/pi";

import { AgentComposer } from "@/components/Flow/AgentComposer";
import {
  useCover,
  WorkspaceCover,
} from "@/components/Workspace/WorkspaceCover";
import { useAgentConversation } from "@/hooks/use-agent-conversation";
import { useAgentMotion } from "@/hooks/use-agent-motion";
import { type ThreadState, useAgentThread } from "@/hooks/use-agent-thread";
import { useConversationSources } from "@/hooks/use-conversation-sources";
import { useFollowInStudio } from "@/hooks/use-follow-in-studio";
import { useRefreshWhenDone } from "@/hooks/use-refresh-when-done";
import type { QueuedMessage } from "@/hooks/use-send-queue";
import { ASK_AGENT_EVENT } from "@/lib/agent/ask";
import { addResearchNote } from "@/lib/agent/client";
import { openCard } from "@/lib/agent/questions";
import {
  findKeptAnswers,
  hasRunningWork,
  withKeptTogether,
} from "@/lib/agent/thread";
import { notifyThreadChanged } from "@/lib/agent/watch-thread";
import { formatCount } from "@/lib/format";
import { startSaving } from "@/lib/notebook/saving";
import { notifyNotebooksChanged } from "@/lib/notebook/watch-notebook";
import type {
  AgentMessage,
  AgentScript,
  Answer,
  ComposerAction,
} from "@/types/agent";

import { AgentContext } from "./AgentContext";
import { AgentHeader } from "./AgentHeader";
import { AgentMessageView } from "./AgentMessageView";
import { AgentSuggestions } from "./AgentSuggestions";
import { AgentThinking } from "./AgentThinking";
import { OutOfCreditDialog } from "./OutOfCreditDialog";
import { WalletQuestionCard } from "./questions/WalletQuestionCard";
import { QueuedMessages } from "./QueuedMessages";
import { ThreadStatus } from "./ThreadStatus";

const BOTTOM_SLACK_PX = 48;

type Conversation = {
  messages: AgentMessage[];
  thinking: boolean;
  send: (message: string) => void;
  stop: () => void;
  // Sent while an answer was being worked on, and waiting for their turn
  queued?: QueuedMessage[];
  unqueue?: (id: string) => void;
  decide?: (messageId: string, decision: "confirm" | "cancel") => void;
  // The strategy the kept conversation is about, which a trade card in it trades
  strategyId?: string;
  answer?: (messageId: string, answers: Answer[]) => Promise<void>;
  suggestions?: string[];
  state?: ThreadState;
  retry?: () => void;
};

// The agent beside a strategy. `strategyId` is for a strategy the person made: the conversation is then the one the API keeps for it, so it
// is the same on every page of the strategy and on every device, and what the agent says comes from the strategy as it stands. Without one
// (a made-up strategy) it is only the page's own script.
export function AgentWorkspace({
  script,
  strategyId,
  actions,
}: {
  script: AgentScript;
  strategyId?: string;
  // Buttons in the text box for what this step of the strategy can ask for
  actions?: readonly ComposerAction[];
}) {
  return strategyId ? (
    <StoredAgent script={script} strategyId={strategyId} actions={actions} />
  ) : (
    <ScriptedAgent script={script} actions={actions} />
  );
}

function ScriptedAgent({
  script,
  actions,
}: {
  script: AgentScript;
  actions?: readonly ComposerAction[];
}) {
  const { messages, thinking, send, stop } = useAgentConversation(
    script.messages
  );
  return (
    <AgentPanel
      script={script}
      conversation={{ messages, thinking, send, stop }}
      actions={actions}
      isScripted
    />
  );
}

function StoredAgent({
  script,
  strategyId,
  actions,
}: {
  script: AgentScript;
  strategyId: string;
  actions?: readonly ComposerAction[];
}) {
  const thread = useAgentThread(strategyId);
  const router = useRouter();
  const { send } = thread;
  useRefreshWhenDone(thread.thinking || hasRunningWork(thread.messages));
  useEffect(() => {
    const onAsk = (event: Event) => send((event as CustomEvent<string>).detail);
    window.addEventListener(ASK_AGENT_EVENT, onAsk);
    return () => window.removeEventListener(ASK_AGENT_EVENT, onAsk);
  }, [send]);
  // The page is asked for again, so its rules show what was just set
  const answer = async (messageId: string, answers: Answer[]) => {
    await thread.answer(messageId, answers);
    router.refresh();
  };
  const decide = async (messageId: string, decision: "confirm" | "cancel") => {
    await thread.decide(messageId, decision);
    router.refresh();
  };
  // The conversation is read again, as it then says where the answer went
  const { retry: reload } = thread;
  const addToResearch = useCallback(
    async (note: string) => {
      const saved = startSaving(strategyId);
      try {
        await addResearchNote(strategyId, note);
        // The research panel reads it now too, not at its next look
        notifyNotebooksChanged();
        notifyThreadChanged();
        await reload();
      } finally {
        saved();
      }
    },
    [strategyId, reload]
  );
  return (
    <>
      <AgentPanel
        addToResearch={addToResearch}
        script={{ ...script, messages: [] }}
        intro={script.messages}
        conversation={{ ...thread, answer, decide, strategyId }}
        actions={actions}
      />
      <OutOfCreditDialog
        open={thread.isOutOfCredit}
        onClose={thread.closeOutOfCredit}
      />
    </>
  );
}

type AgentPanelProps = {
  script: AgentScript;
  conversation: Conversation;
  // What the page says first, before the conversation that is kept: where the strategy is and what to do next
  intro?: AgentMessage[];
  actions?: readonly ComposerAction[];
  isScripted?: boolean;
  addToResearch?: (note: string) => Promise<void>;
};

function AgentPanel({
  script,
  conversation,
  intro = [],
  actions,
  isScripted = false,
  addToResearch,
}: AgentPanelProps) {
  const {
    thinking,
    send,
    stop,
    queued = [],
    unqueue = () => {},
    decide,
    strategyId: conversationStrategyId,
    answer,
    suggestions = [],
    state = "ready",
    retry,
  } = conversation;
  const stream = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const context = useMemo(
    () => ({
      send,
      decide,
      addToResearch,
      strategyId: conversationStrategyId,
    }),
    [send, decide, addToResearch, conversationStrategyId]
  );
  // Nothing is drawn until the kept conversation is in, so it arrives whole and in order instead of piece by piece
  const messages =
    state === "loading" ? [] : [...intro, ...conversation.messages];
  const firstReply = isScripted
    ? script.messages.find(({ from }) => from === "agent")?.id
    : undefined;

  const inResearch = findKeptAnswers(messages);
  const messageIds = withKeptTogether(messages)
    .map(({ id }) => id)
    .join(" ");
  useAgentMotion(stream, messageIds);
  useFollowInStudio(conversation.messages, state === "ready");

  // The questions still waiting open over the page, until the person would rather type
  const card = openCard(messages);
  const [closedCard, setClosedCard] = useState<string>();
  const isAsking = Boolean(card) && card?.id !== closedCard && !thinking;

  // Nothing said yet: the chat opens on a greeting, where there is no cover to open on
  const cover = useCover();
  const isNew =
    !cover && !isScripted && state === "ready" && !conversation.messages.length;
  const { sources } = useConversationSources(messages);
  // What the conversation rests on: the pages it has read or linked and the strategy's stocks
  const sourceCount =
    new Set(sources.map(({ url }) => url)).size + (cover?.stocks.length ?? 0);

  const scrollToBottom = useCallback(() => {
    stream.current?.scrollTo({
      top: stream.current.scrollHeight,
      behavior: "smooth",
    });
  }, []);

  useEffect(() => {
    const element = stream.current;
    if (!element) return;
    const onScroll = () =>
      setAtBottom(
        element.scrollHeight - element.scrollTop - element.clientHeight <
          BOTTOM_SLACK_PX
      );
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => element.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (thinking) scrollToBottom();
  }, [thinking, scrollToBottom]);

  // Questions arrive at the end of the conversation, so it is followed there
  useEffect(() => {
    if (isAsking) scrollToBottom();
  }, [isAsking, scrollToBottom]);

  // A keyboard coming up, or the box growing a line, shortens the stream. Whoever was at the end of it stays there.
  const wasAtBottom = useRef(atBottom);
  useEffect(() => {
    wasAtBottom.current = atBottom;
  }, [atBottom]);
  useEffect(() => {
    const element = stream.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (wasAtBottom.current) element.scrollTo({ top: element.scrollHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // What the agent adds to a message that is being written (Sandworm's agent at work) stays in view, unless the person has scrolled up to read
  const { messages: kept } = conversation;
  useEffect(() => {
    const element = stream.current;
    if (element && atBottom) element.scrollTo({ top: element.scrollHeight });
  }, [kept, suggestions.length, atBottom]);

  return (
    <AgentContext value={context}>
      <aside aria-label="Agent" className="flex h-full min-h-0 flex-col">
        <AgentHeader activityHref={script.activityHref} />
        <div className="relative min-h-0 flex-1">
          <div
            ref={stream}
            aria-live="polite"
            aria-busy={state === "loading"}
            className="absolute inset-0 flex flex-col gap-3 overflow-y-auto overscroll-contain px-[max(1rem,calc((100%-52rem)/2))] py-4"
          >
            {cover && <WorkspaceCover {...cover} sourceCount={sourceCount} />}
            <ThreadStatus state={state} onRetry={retry} />
            {isNew && (
              <div className="flex flex-col gap-2 pt-4">
                <span aria-hidden="true" className="text-3xl">
                  👋
                </span>
                <h3 className="text-2xl leading-tight tracking-tight">
                  Ask about this strategy…
                </h3>
              </div>
            )}
            {withKeptTogether(messages).map(message => (
              <AgentMessageView
                key={message.id}
                message={message}
                thinking={message.id === firstReply}
                isKept={inResearch.has(message.id)}
              />
            ))}
            {thinking && (
              <div className="animate-fade-up">
                <AgentThinking />
              </div>
            )}
            {card && answer && (
              <WalletQuestionCard
                key={card.id}
                questions={card.items}
                isOpen={isAsking}
                onApply={answers => answer(card.id, answers)}
                onClose={() => setClosedCard(card.id)}
              />
            )}
            {card && card.id === closedCard && (
              <button
                type="button"
                onClick={() => setClosedCard(undefined)}
                className="bg-hover-bg flex-none self-start rounded-full px-3.5 py-1.5 text-xs font-medium dark:bg-white/5"
              >
                Answer {formatCount(card.items.length, "question")}
              </button>
            )}
            {state === "ready" && !thinking && !isAsking && (
              <AgentSuggestions
                suggestions={suggestions}
                actions={actions}
                onPick={send}
              />
            )}
          </div>
          {!atBottom && (
            <button
              type="button"
              onClick={scrollToBottom}
              className="animate-fade-up bg-block-surface border-border text-ink-400 hover:bg-hover-bg dark:border-border-tertiary absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium shadow-sm transition-colors"
            >
              <PiArrowDown size={12} aria-hidden="true" />
              Scroll to latest
            </button>
          )}
        </div>
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-1.5 px-3 pt-2 pb-2">
          <QueuedMessages messages={queued} onRemove={unqueue} />
          <AgentComposer
            onSend={send}
            // A kept conversation queues what is sent while it answers; the page's own script takes one at a time
            isDisabled={state === "loading" || (isScripted && thinking)}
            onStop={thinking ? stop : undefined}
            sourceCount={cover ? sourceCount : undefined}
          />
          <p className="text-ink-400 text-center text-[11px]">
            Sandworm can make mistakes, so double-check it.
          </p>
        </div>
      </aside>
    </AgentContext>
  );
}
