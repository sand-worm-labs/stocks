import type { ReactNode } from "react";

import { InlineLogo } from "@/components/SourceLink/InlineLogo";
import { isNotebookLink } from "@/lib/notebook/links";
import { isOutsidePage } from "@/lib/notebook/sources";
import { cn } from "@/lib/utils";

import { NotebookAnchor } from "./NotebookAnchor";

// The agent writes in markdown (an agent outside the app does it all the time), so the chat shows it as it reads: paragraphs, lists, bold,
// code and links. It is built as elements, never as HTML, so nothing an agent writes can run, and only web links are links.

const INLINE =
  /(\*\*[^*\n]+\*\*|\*(?![\s*])[^*\n]*[^\s*]\*|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>)]+[^\s<>).,;:!?])/g;
const LINK_STYLE = "text-link underline underline-offset-2";
const CODE_STYLE =
  "text-primary dark:text-ink-100 rounded-[4px] bg-[#F5E6FD] px-1 py-0.5 font-mono text-[0.9em] dark:bg-white/10";

// A link out to the web shows where it leads by the site's logo
function renderWebLink(key: number, url: string, label: string) {
  if (isNotebookLink(url))
    return (
      <NotebookAnchor key={key} url={url} className={LINK_STYLE}>
        {label}
      </NotebookAnchor>
    );

  return (
    <a
      key={key}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={LINK_STYLE}
    >
      {isOutsidePage(url) && <InlineLogo url={url} />}
      {label}
    </a>
  );
}

function renderInline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4)
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
      return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return (
        <code key={index} className={CODE_STYLE}>
          {part.slice(1, -1)}
        </code>
      );

    const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (link) return renderWebLink(index, link[2]!, link[1]!);
    if (/^https?:\/\//.test(part)) return renderWebLink(index, part, part);
    return part;
  });
}

type Piece =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "bullets"; items: string[] }
  | { kind: "numbers"; start: number; items: string[] }
  | { kind: "heading"; level: number; text: string }
  | { kind: "table"; rows: string[][] }
  | { kind: "rule" };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*(\d+)[.)]\s+(.*)$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const RULE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const ROW = /^\s*\|(.*)\|\s*$/;
// The row of dashes under a table's headings, which says it is one and is not shown
const DIVIDER = /^[\s|:-]+$/;

const splitCells = (row: string) => row.split("|").map(cell => cell.trim());

// A page's headings, as Sandworm sizes them. In the chat every heading is a line of bold.
const PAGE_HEADINGS = [
  "text-2xl font-medium leading-tight",
  "text-lg font-medium leading-snug",
  "text-base font-medium",
];

// Lines are grouped: a run of list lines is one list, a heading stands alone, and the rest are a paragraph until a blank line
function splitPieces(text: string): Piece[] {
  const result: Piece[] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const last = result[result.length - 1];
    const bullet = BULLET.exec(line);
    const number = NUMBER.exec(line);
    const heading = HEADING.exec(line);
    const row = ROW.exec(line);

    if (row && last?.kind === "table") {
      if (!DIVIDER.test(line)) last.rows.push(splitCells(row[1]!));
    } else if (row) result.push({ kind: "table", rows: [splitCells(row[1]!)] });
    else if (!line.trim()) result.push({ kind: "paragraph", lines: [] });
    else if (RULE.test(line))
      result.push({ kind: "rule" }, { kind: "paragraph", lines: [] });
    else if (heading)
      result.push(
        { kind: "heading", level: heading[1]!.length, text: heading[2]! },
        { kind: "paragraph", lines: [] }
      );
    else if (bullet && last?.kind === "bullets") last.items.push(bullet[1]!);
    else if (bullet) result.push({ kind: "bullets", items: [bullet[1]!] });
    else if (number && last?.kind === "numbers") last.items.push(number[2]!);
    // Points with a blank line between them are separate lists, so each keeps the number it was written with
    else if (number)
      result.push({
        kind: "numbers",
        start: Number(number[1]),
        items: [number[2]!],
      });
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

type MarkdownProps = {
  text: string;
  // Read as a page (a notebook's cell) and not as a message
  isDocument?: boolean;
  // The typeface of a page's headings, when it isn't the app's
  headingClassName?: string;
};

export function Markdown({
  text,
  isDocument = false,
  headingClassName,
}: MarkdownProps) {
  const getHeadingStyle = (level: number) =>
    isDocument
      ? cn(
          headingClassName,
          PAGE_HEADINGS[Math.min(level, PAGE_HEADINGS.length) - 1]
        )
      : "font-semibold";

  // A message's points get room between them, so each is read on its own
  const listSpacing = isDocument ? "ml-4 space-y-0.5" : "ml-5 space-y-2";

  return (
    <div className={cn("flex flex-col", isDocument ? "gap-4" : "gap-3")}>
      {splitPieces(text).map((piece, index) => {
        if (piece.kind === "rule")
          return <hr key={index} className="border-border-secondary my-1" />;
        if (piece.kind === "heading")
          return (
            <p key={index} className={getHeadingStyle(piece.level)}>
              {renderInline(piece.text)}
            </p>
          );
        if (piece.kind === "table") {
          const [headings = [], ...rows] = piece.rows;
          return (
            <div
              key={index}
              className="border-border-secondary dark:border-border-tertiary max-w-full overflow-x-auto rounded-lg border"
            >
              <table className="w-full text-left text-[12.5px]">
                <thead className="bg-hover-bg dark:bg-white/5">
                  <tr>
                    {headings.map((cell, at) => (
                      <th key={at} className="px-3 py-1.5 font-semibold">
                        {renderInline(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((cells, at) => (
                    <tr
                      key={at}
                      className="border-border-secondary dark:border-border-tertiary border-t"
                    >
                      {cells.map((cell, column) => (
                        <td key={column} className="px-3 py-1.5 align-top">
                          {renderInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (piece.kind === "bullets")
          return (
            <ul key={index} className={cn("list-disc", listSpacing)}>
              {piece.items.map((item, at) => (
                <li key={at}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        if (piece.kind === "numbers")
          return (
            <ol
              key={index}
              start={piece.start}
              className={cn("list-decimal", listSpacing)}
            >
              {piece.items.map((item, at) => (
                <li key={at}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        return (
          <p key={index}>
            {piece.lines.flatMap((line, at) =>
              at === 0
                ? renderInline(line)
                : [<br key={`br-${at}`} />, ...renderInline(line)]
            )}
          </p>
        );
      })}
    </div>
  );
}
