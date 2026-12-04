import { PiWarning } from "react-icons/pi";

import { Markdown } from "@/components/Agent/blocks/Markdown";
import { reportFont } from "@/config/fonts";
import type { NotebookOutput } from "@/lib/notebook/view";

import { NotebookChart } from "./NotebookChart";
import { NotebookHtml } from "./NotebookHtml";
import { NotebookTable } from "./NotebookTable";

type NotebookOutputViewProps = { output: NotebookOutput; label: string };

// One thing a cell shows
export function NotebookOutputView({ output, label }: NotebookOutputViewProps) {
  switch (output.type) {
    case "markdown":
      return (
        <Markdown
          text={output.text}
          isDocument
          headingClassName={reportFont.className}
        />
      );
    case "text":
      return (
        <pre className="max-h-72 overflow-auto font-mono text-xs leading-5 whitespace-pre-wrap">
          {output.text}
        </pre>
      );
    case "chart":
      return (
        <NotebookChart
          data={output.data}
          layout={output.layout}
          label={label}
        />
      );
    case "html":
      return <NotebookHtml html={output.html} label={label} />;
    case "image":
      return (
        // eslint-disable-next-line @next/next/no-img-element -- the picture is in hand, so there is nothing for next/image to fetch
        <img
          src={`data:image/png;base64,${output.data}`}
          alt={label}
          className="h-auto max-w-full rounded-lg"
        />
      );
    case "table":
      return <NotebookTable {...output} />;
    case "failed":
      return (
        <div className="border-error/50 flex gap-3 border p-3 text-xs">
          <PiWarning
            aria-hidden="true"
            className="text-error size-4 flex-none"
          />
          <div className="flex flex-col gap-1">
            <p className="font-semibold">Your code could not be executed</p>
            <p className="text-ink-400">Open the notebook to see the error.</p>
          </div>
        </div>
      );
    case "unshown":
      return <p className="text-ink-400 text-xs">{output.why}</p>;
  }
}
