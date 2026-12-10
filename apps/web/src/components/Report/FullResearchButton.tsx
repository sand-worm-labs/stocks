import { PiArrowUpRight, PiNotebook } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";
import { cn } from "@/lib/utils";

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
        className={cn(
          buttonVariants({ size: "md" }),
          "min-h-11 w-full gap-2 rounded-xl py-2.5"
        )}
      >
        <PiNotebook size={18} aria-hidden="true" />
        View full notebook
        <PiArrowUpRight size={16} aria-hidden="true" />
      </PublicNotebookLink>
      <p className="text-ink-400 text-center text-xs">
        Every calculation, chart and source. Anyone with the link can read it.
      </p>
    </div>
  );
}
