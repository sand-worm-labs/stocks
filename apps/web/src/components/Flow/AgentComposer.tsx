"use client";

import { useState } from "react";
import { PiArrowUp } from "react-icons/pi";

import { AgentModelSelect } from "@/components/Agent/AgentModelSelect";
import { StopButton } from "@/components/Agent/StopButton";
import { PromptBox } from "@/components/PromptBox/PromptBox";
import { pluralize } from "@/lib/format";

type AgentComposerProps = {
  onSend?: (message: string) => void;
  isDisabled?: boolean;
  // Given while the agent is answering: the send button is then the stop button
  onStop?: () => void;
  className?: string;
  // How many sources the answer can draw on, said beside the send button
  sourceCount?: number;
};

export function AgentComposer({
  onSend,
  isDisabled = false,
  onStop,
  className,
  sourceCount,
}: AgentComposerProps) {
  const [message, setMessage] = useState("");
  const canSend = !isDisabled && message.trim().length > 0;

  function send() {
    if (!canSend) return;
    onSend?.(message.trim());
    setMessage("");
  }

  return (
    <PromptBox
      id="agent-message"
      label="Message"
      value={message}
      onChange={setMessage}
      onSubmit={send}
      className={className}
      isChat
      lead={<AgentModelSelect isIconOnly />}
      controls={
        <>
          {sourceCount !== undefined && (
            <span className="text-ink-400 text-[13px] whitespace-nowrap max-sm:hidden">
              {pluralize(sourceCount, "source")}
            </span>
          )}
          {onStop ? (
            <StopButton onStop={onStop} />
          ) : (
            <button
              type="button"
              aria-label="Send"
              disabled={!canSend}
              // The box keeps the cursor, so a phone's keyboard doesn't drop and rise again around each message
              onPointerDown={event => event.preventDefault()}
              onClick={send}
              className="bg-ink-100 text-block-surface disabled:bg-hover-bg disabled:text-ink-400 flex size-10 flex-none items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed dark:disabled:bg-white/10"
            >
              <PiArrowUp aria-hidden="true" size={19} />
            </button>
          )}
        </>
      }
    />
  );
}
