import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { askAgent } from "@/lib/agent/ask";

import { buildStockAsk } from "./research-asks";
import { SOURCE_ROW } from "./source-row";

// The stocks a strategy is about, each a click from being researched
export function StockList({ symbols }: { symbols: string[] }) {
  return symbols.map(symbol => (
    <button
      key={symbol}
      type="button"
      aria-label={`Research ${symbol}`}
      onClick={() => askAgent(buildStockAsk(symbol))}
      className={SOURCE_ROW}
    >
      <StockAvatar symbol={symbol} className="size-6 text-[10px]" />
      <span className="min-w-0 flex-1 truncate">{symbol}</span>
      <span className="text-ink-400 text-xs opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-lg:opacity-100">
        Research
      </span>
    </button>
  ));
}
