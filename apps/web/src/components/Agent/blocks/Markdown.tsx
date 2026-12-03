import type { ReactNode } from "react";

// The agent writes in markdown (an agent outside the app does it all the time), so the chat shows it as it reads: paragraphs, lists, bold,
// code and links. It is built as elements, never as HTML, so nothing an agent writes can run, and only web links are links.

const INLINE =
  /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>)]+[^\s<>).,;:!?])/g;
const LINK_STYLE = "text-link underline underline-offset-2";
const CODE_STYLE =
  "rounded bg-black/5 px-1 py-0.5 font-mono text-[12px] dark:bg-white/10";

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4)
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return (
        <code key={index} className={CODE_STYLE}>
          {part.slice(1, -1)}
        </code>
      );

    const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (link)
      return (
        <a
          key={index}
          href={link[2]}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_STYLE}
        >
          {link[1]}
        </a>
      );
    if (/^https?:\/\//.test(part))
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_STYLE}
        >
          {part}
        </a>
      );
    return part;
  });
}

type Piece =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "bullets"; items: string[] }
  | { kind: "numbers"; items: string[] }
  | { kind: "heading"; text: string };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;

// Lines are grouped: a run of list lines is one list, a heading stands alone, and the rest are a paragraph until a blank line
function pieces(text: string): Piece[] {
  const result: Piece[] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const last = result[result.length - 1];
    const bullet = BULLET.exec(line);
    const number = NUMBER.exec(line);
    const heading = HEADING.exec(line);

    if (!line.trim()) result.push({ kind: "paragraph", lines: [] });
    else if (heading)
      result.push(
        { kind: "heading", text: heading[1]! },
        { kind: "paragraph", lines: [] }
      );
    else if (bullet && last?.kind === "bullets") last.items.push(bullet[1]!);
    else if (bullet) result.push({ kind: "bullets", items: [bullet[1]!] });
    else if (number && last?.kind === "numbers") last.items.push(number[1]!);
    else if (number) result.push({ kind: "numbers", items: [number[1]!] });
    else if (last?.kind === "paragraph") last.lines.push(line);
    else result.push({ kind: "paragraph", lines: [line] });
  }
  return result.filter(
    piece => piece.kind !== "paragraph" || piece.lines.length > 0
  );
}

/// Whether a text is written in markdown, or is a plain sentence that can be streamed in word by word
export const isMarkdown = (text: string) =>
  /\n|\*\*|`|\]\(https?:|^\s*(#|[-*•]\s|\d+[.)]\s)|https?:\/\//.test(text);

export function Markdown({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-2">
      {pieces(text).map((piece, index) => {
        if (piece.kind === "heading")
          return (
            <p key={index} className="font-semibold">
              {inline(piece.text)}
            </p>
          );
        if (piece.kind === "bullets")
          return (
            <ul key={index} className="ml-4 list-disc space-y-0.5">
              {piece.items.map((item, at) => (
                <li key={at}>{inline(item)}</li>
              ))}
            </ul>
          );
        if (piece.kind === "numbers")
          return (
            <ol key={index} className="ml-4 list-decimal space-y-0.5">
              {piece.items.map((item, at) => (
                <li key={at}>{inline(item)}</li>
              ))}
            </ol>
          );
        return (
          <p key={index}>
            {piece.lines.flatMap((line, at) =>
              at === 0
                ? inline(line)
                : [<br key={`br-${at}`} />, ...inline(line)]
            )}
          </p>
        );
      })}
    </div>
  );
}
