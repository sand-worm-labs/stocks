"use client";

import { useState } from "react";
import { PiPaperPlaneTilt } from "react-icons/pi";

import { AgentModelSelect } from "@/components/Agent/AgentModelSelect";
import { buttonVariants } from "@/components/Button/Button";
import { PromptBox } from "@/components/PromptBox/PromptBox";
import { AGENT_PROMPTS } from "@/constants/flow";
import { cn } from "@/lib/utils";
import type { ComposerAction } from "@/types/agent";

type AgentComposerProps = {
  onSend?: (message: string) => void;
  // What the box hints at while it is empty. For a strategy's own conversation these are things the agent really does.
  prompts?: readonly string[];
  actions?: readonly ComposerAction[];
  isDisabled?: boolean;
  className?: string;
};

export function AgentComposer({
  onSend,
  prompts = AGENT_PROMPTS,
  actions = [],
  isDisabled = false,
  className,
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
      prompts={prompts.length ? prompts : AGENT_PROMPTS}
      className={className}
      isChat
      actions={
        actions.length > 0 &&
        actions.map(action => (
          <button
            key={action.label}
            type="button"
            disabled={isDisabled}
            // What is half typed stays in the box: the button asks its own question
            onClick={() => onSend?.(action.message)}
            className={buttonVariants({
              intent: "outline",
              size: "compact",
              className: "min-h-0 rounded-full px-3 py-1.5 text-xs",
            })}
          >
            {action.label}
          </button>
        ))
      }
      controls={
        <>
          <AgentModelSelect />
          <button
            type="button"
            aria-label="Send"
            disabled={!canSend}
            // The box keeps the cursor, so a phone's keyboard doesn't drop and rise again around each message
            onPointerDown={event => event.preventDefault()}
            onClick={send}
            className={cn(
              buttonVariants({ intent: "create", size: "compact" }),
              "min-h-0 rounded-full p-2.5",
              !canSend &&
                "bg-disabled dark:bg-disabled cursor-not-allowed border-transparent dark:text-white"
            )}
          >
            <PiPaperPlaneTilt size={18} />
          </button>
        </>
      }
    />
  );
}
