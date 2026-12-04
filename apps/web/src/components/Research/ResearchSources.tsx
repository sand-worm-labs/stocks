import { PiArrowUpRight, PiLightbulb } from "react-icons/pi";

import { SourceLogo } from "@/components/SourceLink/SourceLogo";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { askAgent } from "@/lib/agent/ask";
import type { Finding } from "@/types/design";

import { researchStockAsk } from "./research-asks";

type ResearchSourcesProps = {
  stocks: string[];
  findings: Finding[];
  // The idea the strategy was made from, in the person's words
  idea?: string;
};

const HEADING = "text-ink-400 px-2 pb-1 text-xs";
const ROW =
  "hover:bg-hover-bg group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm transition-colors dark:hover:bg-white/5";

const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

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
          {stocks.map(symbol => (
            <button
              key={symbol}
              type="button"
              aria-label={`Research ${symbol}`}
              onClick={() => askAgent(researchStockAsk(symbol))}
              className={ROW}
            >
              <StockAvatar symbol={symbol} className="size-6 text-[10px]" />
              <span className="min-w-0 flex-1 truncate">{symbol}</span>
              <span className="text-ink-400 text-xs opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-lg:opacity-100">
                Research
              </span>
            </button>
          ))}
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
            className={ROW}
          >
            <SourceLogo name={siteOf(url)} url={url} />
            <span className="min-w-0 flex-1 truncate">{siteOf(url)}</span>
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
