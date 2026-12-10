import { PiArrowUpRight, PiLightbulb } from "react-icons/pi";

import { SourceLogo } from "@/components/SourceLink/SourceLogo";
import { WORKSPACE_ROW } from "@/constants/workspace";
import type { Finding } from "@/types/design";

import { StockList } from "./StockList";

type ResearchSourcesProps = {
  stocks: string[];
  findings: Finding[];
  // The idea the strategy was made from, in the person's words
  idea?: string;
};

const HEADING = "text-ink-400 px-2 pb-1 text-xs";

const getSite = (url: string) => new URL(url).hostname.replace(/^www\./, "");

// What the research is about and where it comes from: the idea, the stocks, each a click from being researched, and every page read
export function ResearchSources({
  stocks,
  findings,
  idea,
}: ResearchSourcesProps) {
  const pages = [...new Set(findings.map(({ url }) => url))];

  return (
    <div className="flex flex-col gap-4">
      {idea && (
        <div>
          <h3 className={HEADING}>Your idea</h3>
          <p className="flex gap-2.5 px-2 py-1 text-[13px] leading-5">
            <PiLightbulb
              aria-hidden="true"
              size={16}
              className="text-mark mt-0.5 flex-none"
            />
            <span className="[overflow-wrap:anywhere]">{idea}</span>
          </p>
        </div>
      )}
      {stocks.length > 0 && (
        <div>
          <h3 className={HEADING}>Stocks · {stocks.length}</h3>
          <StockList symbols={stocks} />
        </div>
      )}
      <div>
        <h3 className={HEADING}>Web · {pages.length}</h3>
        {pages.map(url => (
          <a
            key={url}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={WORKSPACE_ROW}
          >
            <SourceLogo name={getSite(url)} url={url} />
            <span className="min-w-0 flex-1 truncate">{getSite(url)}</span>
            <PiArrowUpRight aria-hidden="true" className="text-ink-400" />
          </a>
        ))}
        {!pages.length && (
          <p className="text-ink-400 px-2 py-1 text-[13px]">
            No web pages read yet.
          </p>
        )}
      </div>
    </div>
  );
}
