"use client";

import { useState } from "react";
import { PiPaperPlaneTilt } from "react-icons/pi";

import { AgentModelSelect } from "@/components/Agent/AgentModelSelect";
import { StopButton } from "@/components/Agent/StopButton";
import { hasTouchKeyboard } from "@/components/PromptBox/PromptBox";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";

type AgentComposerProps = {
  onSend?: (message: string) => void;
  isDisabled?: boolean;
  // Given while the agent is answering: the stop button is then shown, with send beside it once there is something to queue
  onStop?: () => void;
  className?: string;
  // How many sources the answer can draw on, said beside the send button
  sourceCount?: number;
};

// Sandworm's chat box (sandworm-web, components/Chats/MiniChatInput.tsx): the words on top, then the model and the send button
export function AgentComposer({
  onSend,
  isDisabled = false,
  onStop,
  className,
  sourceCount = 0,
}: AgentComposerProps) {
  const [message, setMessage] = useState("");
  const canSend = !isDisabled && message.trim().length > 0;

  function send() {
    if (!canSend) return;
    onSend?.(message.trim());
    setMessage("");
  }

  return (
    <div
      className={cn(
        "bg-block-surface border-border-secondary dark:border-border-tertiary focus-within:border-primary w-full rounded-2xl border shadow-sm transition-colors",
        className
      )}
    >
      <label className="sr-only" htmlFor="agent-message">
        Message
      </label>
      <textarea
        id="agent-message"
        rows={2}
        value={message}
        placeholder={
          onStop && !isDisabled
            ? "Queue another message..."
            : "Ask a question or research a stock..."
        }
        onChange={event => setMessage(event.target.value)}
        onKeyDown={event => {
          if (event.key !== "Enter" || event.shiftKey) return;
          // Enter that picks a word from an input method's list is not the person sending
          if (event.nativeEvent.isComposing || hasTouchKeyboard()) return;
          event.preventDefault();
          send();
        }}
        className="placeholder:text-ink-300 block field-sizing-content max-h-48 min-h-12 w-full resize-none bg-transparent px-4 pt-3 pb-1 text-base outline-none md:text-sm"
      />
      <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
        <span className="text-ink-400 text-[11px] whitespace-nowrap">
          {sourceCount > 0 && formatCount(sourceCount, "source")}
        </span>
        <div className="flex min-w-0 items-center gap-2">
          <AgentModelSelect />
          {onStop && <StopButton onStop={onStop} />}
          {(!onStop || canSend) && (
            <button
              type="button"
              aria-label="Send"
              disabled={!canSend}
              // The box keeps the cursor, so a phone's keyboard doesn't drop and rise again around each message
              onPointerDown={event => event.preventDefault()}
              onClick={send}
              className="bg-primary text-primary-foreground disabled:border-border-secondary disabled:text-ink-400 dark:disabled:border-border-tertiary flex size-7 flex-none items-center justify-center rounded-full border border-transparent transition-colors disabled:cursor-not-allowed disabled:bg-transparent max-lg:size-9"
            >
              <PiPaperPlaneTilt aria-hidden="true" size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
