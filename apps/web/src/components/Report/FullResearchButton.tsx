import { PiArrowUpRight, PiNotebook } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";

// The way to all of the work: the research notebook, as anyone with its link reads it
export function FullResearchButton({
  notebook,
}: {
  notebook: { url: string; publicUrl?: string };
}) {
  return (
    <div className="flex flex-col gap-1.5 print:hidden">
      <PublicNotebookLink
        url={notebook.url}
        publicUrl={notebook.publicUrl}
        className={buttonVariants({
          className: "min-h-16 w-full gap-3 text-xl font-semibold",
        })}
      >
        <PiNotebook size={26} aria-hidden="true" />
        View full notebook
        <PiArrowUpRight size={22} aria-hidden="true" />
      </PublicNotebookLink>
      <p className="text-ink-400 text-center text-xs">
        Every calculation, chart and source. Anyone with the link can read it.
      </p>
    </div>
  );
}
