"use client";

import type { ReactNode } from "react";
import { PiPlus } from "react-icons/pi";

import { useTypewriterPlaceholder } from "@/hooks/use-typewriter-placeholder";
import { cn } from "@/lib/utils";

type PromptBoxProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  prompts: readonly string[];
  controls: ReactNode;
  // Buttons for what can be asked in one tap, kept inside the box
  actions?: ReactNode;
  className?: string;
  // A conversation's box: on a phone it is one line that grows, as in a messaging app, under a hint that stays still
  isChat?: boolean;
};

const PHONE_HINT = "Ask a question…";

// A finger's keyboard has no Shift+Enter, so there Enter starts a new line and the button sends
const hasTouchKeyboard = () =>
  window.matchMedia?.("(pointer: coarse)").matches ?? false;

export function PromptBox({
  id,
  label,
  value,
  onChange,
  onSubmit,
  prompts,
  controls,
  actions,
  className,
  isChat = false,
}: PromptBoxProps) {
  const placeholder = useTypewriterPlaceholder(prompts, value.length === 0);

  return (
    <div
      className={cn(
        "border-hover-border bg-block-surface dark:border-chat-input-border dark:bg-chat-input-bg focus-within:border-primary relative flex min-h-[120px] w-full flex-col rounded-3xl border-[1.5px] shadow-[0_3.5px_24px_rgba(120,147,208,0.09)] transition-all duration-300 dark:shadow-none",
        isChat && "max-lg:min-h-0 max-lg:flex-row max-lg:items-end",
        // On a phone the buttons take a line of their own under what is typed
        isChat && Boolean(actions) && "max-lg:flex-wrap",
        className
      )}
    >
      {value.length === 0 && (
        <p
          aria-hidden="true"
          className={cn(
            "text-ink-300 dark:text-ink-400 pointer-events-none absolute top-4 right-5 left-5 text-base break-words whitespace-pre-wrap md:text-sm",
            isChat && "max-lg:top-3 max-lg:left-4"
          )}
        >
          <span className={cn(isChat && "max-lg:hidden")}>
            {placeholder}
            <span className="bg-ink-300 dark:bg-ink-400 ml-0.5 inline-block h-[13px] w-px animate-pulse align-middle" />
          </span>
          {isChat && <span className="lg:hidden">{PHONE_HINT}</span>}
        </p>
      )}
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <textarea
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
          "field-sizing-content max-h-64 min-h-[4.5rem] w-full resize-none bg-transparent px-5 pt-4 pb-2 text-base outline-none md:text-sm",
          isChat &&
            "max-lg:max-h-32 max-lg:min-h-12 max-lg:min-w-0 max-lg:flex-1 max-lg:py-3 max-lg:pr-1 max-lg:pl-4"
        )}
      />
      {actions && (
        <div
          className={cn(
            "flex flex-wrap gap-2 px-4 pb-2",
            isChat && "max-lg:order-last max-lg:w-full max-lg:px-3"
          )}
        >
          {actions}
        </div>
      )}
      <div
        className={cn(
          "flex items-center justify-between gap-2 px-4 pb-3",
          isChat && "max-lg:flex-none max-lg:p-1.5"
        )}
      >
        <button
          type="button"
          aria-label="Attach files"
          title="Attach files"
          className={cn(
            "border-border-cool text-ink-100 dark:text-ink-400 hover:bg-hover-bg hover:border-primary flex-none rounded-full border p-2.5 transition-colors dark:hover:bg-white/5",
            // Attaching does nothing yet, and a phone's chat line has no room for what does nothing
            isChat && "max-lg:hidden"
          )}
        >
          <PiPlus size={18} />
        </button>
        <div className="flex min-w-0 items-center gap-2">{controls}</div>
      </div>
    </div>
  );
}
