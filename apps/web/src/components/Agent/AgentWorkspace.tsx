"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PiArrowDown } from "react-icons/pi";

import { AgentComposer } from "@/components/Flow/AgentComposer";
import { useAgentConversation } from "@/hooks/use-agent-conversation";
import { useAgentMotion } from "@/hooks/use-agent-motion";
import { type ThreadState, useAgentThread } from "@/hooks/use-agent-thread";
import { useRefreshWhenDone } from "@/hooks/use-refresh-when-done";
import { ASK_AGENT_EVENT } from "@/lib/agent/ask";
import { openCard } from "@/lib/agent/questions";
import { hasRunningWork } from "@/lib/agent/thread";
import { pluralize } from "@/lib/format";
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
import { WalletQuestionCard } from "./questions/WalletQuestionCard";
import { ThreadStatus } from "./ThreadStatus";

const BOTTOM_SLACK_PX = 48;
// What a kept conversation's empty box says when nothing is offered. The made-up examples would be about someone else's rules.
const OPEN_HINTS = ["Ask about this strategy, or say what to change"];

type Conversation = {
  messages: AgentMessage[];
  thinking: boolean;
  send: (message: string) => void;
  decide?: (messageId: string, decision: "confirm" | "cancel") => void;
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
  const { messages, thinking, send } = useAgentConversation(script.messages);
  return (
    <AgentPanel
      script={script}
      conversation={{ messages, thinking, send }}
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
  return (
    <AgentPanel
      script={{ ...script, messages: [] }}
      intro={script.messages}
      conversation={{ ...thread, answer, decide }}
      actions={actions}
    />
  );
}

type AgentPanelProps = {
  script: AgentScript;
  conversation: Conversation;
  // What the page says first, before the conversation that is kept: where the strategy is and what to do next
  intro?: AgentMessage[];
  actions?: readonly ComposerAction[];
  isScripted?: boolean;
};

function AgentPanel({
  script,
  conversation,
  intro = [],
  actions,
  isScripted = false,
}: AgentPanelProps) {
  const {
    thinking,
    send,
    decide,
    answer,
    suggestions = [],
    state = "ready",
    retry,
  } = conversation;
  const stream = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const context = useMemo(() => ({ send, decide }), [send, decide]);
  // Nothing is drawn until the kept conversation is in, so it arrives whole and in order instead of piece by piece
  const messages =
    state === "loading" ? [] : [...intro, ...conversation.messages];
  const firstReply = isScripted
    ? script.messages.find(({ from }) => from === "agent")?.id
    : undefined;

  useAgentMotion(stream, messages.length);

  const hints = suggestions.length || isScripted ? suggestions : OPEN_HINTS;

  // The questions still waiting open over the page, until the person would rather type
  const card = openCard(messages);
  const [closedCard, setClosedCard] = useState<string>();
  const isAsking = Boolean(card) && card?.id !== closedCard && !thinking;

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
  }, [kept, atBottom]);

  return (
    <AgentContext value={context}>
      <aside
        aria-label="Agent"
        className="border-border-secondary bg-block-surface dark:border-border-tertiary flex h-full flex-col border-t lg:border-t-0 lg:border-l"
      >
        <AgentHeader activityHref={script.activityHref} />
        <div className="relative min-h-0 flex-1">
          <div
            ref={stream}
            aria-live="polite"
            aria-busy={state === "loading"}
            className="absolute inset-0 flex flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4"
          >
            <ThreadStatus state={state} onRetry={retry} />
            {messages.map(message => (
              <AgentMessageView
                key={message.id}
                message={message}
                thinking={message.id === firstReply}
              />
            ))}
            {thinking && (
              <div className="animate-fade-up">
                <AgentThinking />
              </div>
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
        <div className="flex flex-col gap-2.5 p-3">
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
              className="border-border hover:bg-hover-bg dark:border-border-tertiary self-start rounded-full border px-3 py-1 text-xs font-medium"
            >
              Answer {pluralize(card.items.length, "question")}
            </button>
          )}
          {state === "ready" && !thinking && !isAsking && (
            <AgentSuggestions suggestions={suggestions} onPick={send} />
          )}
          <AgentComposer
            onSend={send}
            prompts={hints}
            actions={actions}
            isDisabled={thinking || state === "loading"}
          />
        </div>
      </aside>
    </AgentContext>
  );
}
