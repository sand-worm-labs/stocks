import { isMarkdown, Markdown } from "./Markdown";

const WORDS =
  "w-fit max-w-full text-[13px] leading-relaxed [overflow-wrap:anywhere] max-lg:text-[15px]";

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
