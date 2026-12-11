"use client";

import { useState } from "react";

import { hasTouchKeyboard } from "@/components/PromptBox/PromptBox";
import { MESSAGE_MAX_LENGTH } from "@/lib/agent/queue";

type EditMessageProps = {
  text: string;
  onCancel: () => void;
  // Not given while an answer is being written
  onSend?: (words: string) => void;
};

const BUTTON = "rounded-full px-3.5 py-1.5 text-xs font-medium max-lg:py-2.5";

export function EditMessage({ text, onCancel, onSend }: EditMessageProps) {
  const [draft, setDraft] = useState(text);
  const words = draft.trim();
  const canSend =
    Boolean(onSend) && words.length > 0 && words.length <= MESSAGE_MAX_LENGTH;

  function send() {
    if (canSend) onSend?.(words);
  }

  return (
    <div className="border-border-secondary dark:border-border-tertiary focus-within:border-primary bg-block-surface w-full rounded-2xl border p-3">
      <textarea
        aria-label="Edit your message"
        autoFocus
        value={draft}
        maxLength={MESSAGE_MAX_LENGTH}
        onFocus={event => {
          const end = event.target.value.length;
          event.target.setSelectionRange(end, end);
        }}
        onChange={event => setDraft(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Escape") return onCancel();
          if (event.key !== "Enter" || event.shiftKey) return;
          if (event.nativeEvent.isComposing || hasTouchKeyboard()) return;
          event.preventDefault();
          send();
        }}
        className="block field-sizing-content max-h-48 w-full resize-none bg-transparent px-1 text-base outline-none md:text-[13px]"
      />
      <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
        <p className="text-ink-300 mr-auto px-1 text-[11px]">
          Replaces everything after this message.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className={`${BUTTON} hover:bg-hover-bg`}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={send}
          disabled={!canSend}
          className={`${BUTTON} bg-primary text-primary-foreground disabled:opacity-50`}
        >
          Send
        </button>
      </div>
    </div>
  );
}
