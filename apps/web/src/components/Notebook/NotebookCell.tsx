import { PiCode, PiDatabase, PiWarning } from "react-icons/pi";

import { proseFont } from "@/config/fonts";
import type { NotebookTile } from "@/lib/notebook/view";
import { cn } from "@/lib/utils";

import { NotebookOutputView } from "./NotebookOutputView";

type Cell = Extract<NotebookTile, { kind: "cell" }>;

// Words are the report itself: no card, no label, set in the report's own typeface
function Words({ cell: { title, outputs } }: { cell: Cell }) {
  return (
    <section
      aria-label={title || undefined}
      className={cn(
        proseFont.className,
        "flex min-w-0 flex-col gap-3 text-[15px] leading-7 [overflow-wrap:anywhere]"
      )}
    >
      {outputs.map((output, index) => (
        <NotebookOutputView key={index} output={output} label={title} />
      ))}
    </section>
  );
}

// A cell that ran: its title, then what it put out. The code stays in the notebook. One that failed has nothing to show, so it is a
// single line.
function Ran({ cell: { type, title, outputs } }: { cell: Cell }) {
  const Icon = type === "sql" ? PiDatabase : PiCode;
  const shown = outputs.filter(output => output.type !== "failed");
  const hasFailed = shown.length < outputs.length;

  return (
    <section
      aria-label={title || undefined}
      className="border-border-secondary bg-block-surface dark:border-border-tertiary min-w-0 overflow-hidden rounded-xl border"
    >
      <header className="flex min-h-10 items-center gap-2 px-3 text-[13px]">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-6 flex-none items-center justify-center rounded-lg",
            hasFailed ? "bg-error/10 text-error" : "bg-mark-soft text-mark"
          )}
        >
          <Icon />
        </span>
        <h4 className="min-w-0 flex-1 truncate font-medium">{title}</h4>
        {hasFailed && (
          <span className="text-error flex flex-none items-center gap-1 text-xs">
            <PiWarning aria-hidden="true" />
            Didn&apos;t run
          </span>
        )}
      </header>
      {shown.length > 0 && (
        <div className="border-border-secondary dark:border-border-tertiary flex flex-col gap-3 border-t p-3 text-[13px] leading-relaxed [overflow-wrap:anywhere]">
          {shown.map((output, index) => (
            <NotebookOutputView key={index} output={output} label={title} />
          ))}
        </div>
      )}
    </section>
  );
}

// One cell of the notebook
export function NotebookCell({ cell }: { cell: Cell }) {
  const isWords = cell.type === "markdown" || cell.type === "text";
  if (isWords) return <Words cell={cell} />;
  return <Ran cell={cell} />;
}
