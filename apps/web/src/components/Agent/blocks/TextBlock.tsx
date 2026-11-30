import { isMarkdown, Markdown } from "./Markdown"

const BUBBLE =
  "bg-block-surface border-border-secondary dark:border-border-tertiary w-fit max-w-full rounded-2xl rounded-bl-sm border px-4 py-2.5 text-[13px] leading-relaxed [overflow-wrap:anywhere]"

// A plain sentence is streamed in by the agent's motion, from `data-stream`, so what is here is the whole of it for anyone the motion doesn't
// run for. Markdown is shown as it is formatted, whole: the motion types text in as plain text, which would flatten the list or the link.
export function TextBlock({ text }: { text: string }) {
  if (isMarkdown(text)) {
    return (
      <div data-block className={BUBBLE}>
        <Markdown text={text} />
      </div>
    )
  }

  return (
    <p data-block data-stream={text} className={BUBBLE}>
      {text}
    </p>
  )
}
