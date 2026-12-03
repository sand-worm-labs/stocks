import { AppLink } from "@/components/AppLink/AppLink";
import { BriefTabLink } from "@/components/Brief/BriefTabs";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import type { Stock } from "@/types/markets";

export function StockShortcuts({
  stocks,
  total,
}: {
  stocks: Stock[];
  total: number;
}) {
  return (
    <section className="flex flex-wrap items-center gap-2">
      <h2 className="text-ink-400 mr-1 text-sm font-medium">
        Or build around a stock
      </h2>
      <div className="contents">
        {stocks.map(({ symbol }) => (
          <BriefTabLink
            key={symbol}
            tab="stockPicker"
            className="border-border hover:border-primary dark:border-border-tertiary flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm font-medium transition-colors"
          >
            <StockAvatar symbol={symbol} className="size-6" />
            {symbol}
          </BriefTabLink>
        ))}
        <AppLink
          route="markets"
          className="text-ink-400 hover:text-ink-100 flex items-center px-2 text-sm font-medium"
        >
          Browse all {total} →
        </AppLink>
      </div>
    </section>
  );
}
