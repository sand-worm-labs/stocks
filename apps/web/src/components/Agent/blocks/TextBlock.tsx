import { isMarkdown, Markdown } from "./Markdown";

// Sandworm's answer bubble (sandworm-web, components/Chats/ChatBubble.tsx): bare on a light panel, outlined on a dark one
const WORDS =
  "text-ink-500 dark:text-ink-200 dark:border-border-tertiary w-fit max-w-full rounded-2xl rounded-bl-sm py-1 text-[13px] leading-relaxed [overflow-wrap:anywhere] max-lg:text-[15px] dark:border dark:px-4 dark:py-2.5";

// A plain sentence is streamed in by the agent's motion, from `data-stream`, so what is here is the whole of it for anyone the motion doesn't
// run for. Markdown is shown as it is formatted, whole: the motion types text in as plain text, which would flatten the list or the link.
export function TextBlock({ text }: { text: string }) {
  if (isMarkdown(text)) {
    return (
      <div data-block className={WORDS}>
        <Markdown text={text} />
      </div>
    );
  }

  return (
    <p data-block data-stream={text} className={WORDS}>
      {text}
    </p>
  );
}
