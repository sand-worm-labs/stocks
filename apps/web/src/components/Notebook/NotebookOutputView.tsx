import { Markdown } from "@/components/Agent/blocks/Markdown";
import type { NotebookOutput } from "@/lib/notebook/view";

import { NotebookChart } from "./NotebookChart";
import { NotebookHtml } from "./NotebookHtml";
import { NotebookTable } from "./NotebookTable";

type NotebookOutputViewProps = { output: NotebookOutput; label: string };

// One thing a cell shows
export function NotebookOutputView({ output, label }: NotebookOutputViewProps) {
  switch (output.type) {
    case "markdown":
      return <Markdown text={output.text} />;
    case "text":
      return (
        <pre className="max-h-60 overflow-auto text-[11.5px] leading-5 whitespace-pre-wrap">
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
    case "unshown":
      return <p className="text-ink-400 text-xs">{output.why}</p>;
  }
}
