import { PiClock, PiX } from "react-icons/pi";

import type { QueuedMessage } from "@/hooks/use-send-queue";

type QueuedMessagesProps = {
  messages: QueuedMessage[];
  onRemove: (id: string) => void;
};

// What was sent while the agent was still answering, above the box until its turn comes
export function QueuedMessages({ messages, onRemove }: QueuedMessagesProps) {
  if (!messages.length) return null;

  return (
    <ul
      aria-label="Queued messages"
      className="flex max-h-32 flex-col gap-1 overflow-y-auto"
    >
      {messages.map(({ id, text }) => (
        <li
          key={id}
          className="bg-hover-bg text-ink-400 flex items-center gap-2 rounded-xl py-1.5 pr-1.5 pl-3 text-[13px] leading-5 dark:bg-white/5"
        >
          <PiClock aria-hidden="true" className="flex-none" />
          <span className="sr-only">Queued:</span>
          <span className="min-w-0 flex-1 truncate">{text}</span>
          <button
            type="button"
            onClick={() => onRemove(id)}
            aria-label={`Remove queued message: ${text}`}
            className="flex size-6 flex-none items-center justify-center rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10"
          >
            <PiX aria-hidden="true" size={12} />
          </button>
        </li>
      ))}
    </ul>
  );
}
