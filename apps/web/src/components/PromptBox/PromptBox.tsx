"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";
import { PiPlus } from "react-icons/pi";

import { useTypewriterPlaceholder } from "@/hooks/use-typewriter-placeholder";
import { cn } from "@/lib/utils";

type PromptBoxProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  // Typed out one after another as the hint. A conversation's box has one hint that stays still.
  prompts?: readonly string[];
  controls: ReactNode;
  // At the front of a conversation's box, before the words
  lead?: ReactNode;
  className?: string;
  // A conversation's box: one line that grows, as in a messaging app
  isChat?: boolean;
};

const CHAT_HINT = "Ask a question or create something";

// A finger's keyboard has no Shift+Enter, so there Enter starts a new line and the button sends
export const hasTouchKeyboard = () =>
  window.matchMedia?.("(pointer: coarse)").matches ?? false;

export function PromptBox({
  id,
  label,
  value,
  onChange,
  onSubmit,
  prompts = [],
  controls,
  lead,
  className,
  isChat = false,
}: PromptBoxProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  // Safari has no `field-sizing`, so a box that was only as tall as its first lines hid the rest of what was typed behind
  // its buttons. The box is sized to its words here, and the CSS max-height stops it at a part of the screen.
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [value]);
  const placeholder = useTypewriterPlaceholder(
    prompts,
    !isChat && value.length === 0
  );

  return (
    <div
      className={cn(
        "border-hover-border bg-block-surface dark:border-chat-input-border dark:bg-chat-input-bg focus-within:border-primary relative flex min-h-[120px] w-full flex-col rounded-3xl border-[1.5px] shadow-[0_3.5px_24px_rgba(120,147,208,0.09)] transition-all duration-300 dark:shadow-none",
        isChat &&
          "border-border-secondary dark:border-border-tertiary min-h-0 flex-row items-end rounded-2xl border shadow-[0_2px_14px_rgba(0,0,0,0.07)]",
        className
      )}
    >
      {value.length === 0 && (
        <p
          aria-hidden="true"
          className={cn(
            "text-ink-300 dark:text-ink-400 pointer-events-none absolute top-4 right-5 left-5 text-base break-words whitespace-pre-wrap md:text-sm",
            isChat &&
              "top-4 right-32 left-5 overflow-hidden text-sm text-ellipsis whitespace-nowrap",
            isChat && lead && "left-14"
          )}
        >
          {isChat ? (
            CHAT_HINT
          ) : (
            <>
              {placeholder}
              <span className="bg-ink-300 dark:bg-ink-400 ml-0.5 inline-block h-[13px] w-px animate-pulse align-middle" />
            </>
          )}
        </p>
      )}
      {lead && <div className="flex-none self-end pb-2.5 pl-2.5">{lead}</div>}
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <textarea
        ref={field}
        id={id}
        rows={isChat ? 1 : 2}
        value={value}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key !== "Enter" || event.shiftKey) return;
          // Enter that picks a word from an input method's list is not the person sending
          if (event.nativeEvent.isComposing || hasTouchKeyboard()) return;
          event.preventDefault();
          onSubmit?.();
        }}
        className={cn(
          "max-h-[40dvh] min-h-[4.5rem] w-full resize-none bg-transparent px-5 pt-4 pb-2 text-base outline-none md:max-h-64 md:text-sm",
          isChat &&
            "max-h-32 min-h-14 min-w-0 flex-1 py-4 pr-1 pl-5 md:max-h-32",
          isChat && lead && "pl-1.5"
        )}
      />
      <div
        className={cn(
          "flex items-center justify-between gap-2 px-4 pb-3",
          isChat && "flex-none p-2"
        )}
      >
        <button
          type="button"
          aria-label="Attach files"
          title="Attach files"
          className={cn(
            "border-border-cool text-ink-100 dark:text-ink-400 hover:bg-hover-bg hover:border-primary flex-none rounded-full border p-2.5 transition-colors dark:hover:bg-white/5",
            // Attaching does nothing yet, and a chat's line has no room for what does nothing
            isChat && "hidden"
          )}
        >
          <PiPlus size={18} />
        </button>
        <div className="flex min-w-0 items-center gap-2">{controls}</div>
      </div>
    </div>
  );
}
