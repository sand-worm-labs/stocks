import type { ReactNode } from "react";

import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const MOST_SHOWN = 5;

type InvestCardProps = {
  name: string;
  kind: string;
  // One short line under the name
  detail: string;
  symbols: string[];
  // How many stocks there are, when more than the symbols given
  stockCount?: number;
  actions: ReactNode;
};

// One thing to invest in, the same shape whether it is a basket, an ETF or a strategy
export function InvestCard({
  name,
  kind,
  detail,
  symbols,
  stockCount = symbols.length,
  actions,
}: InvestCardProps) {
  const shown = symbols.slice(0, MOST_SHOWN);
  const more = stockCount - shown.length;

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate text-lg font-medium">{name}</h3>
        <Badge>{kind}</Badge>
      </div>
      <div className="flex min-h-9 items-center">
        <div className="flex -space-x-2">
          {shown.map(symbol => (
            <StockAvatar
              key={symbol}
              symbol={symbol}
              className="ring-block-surface size-9 ring-2"
            />
          ))}
        </div>
        {more > 0 && <span className="text-ink-400 ml-2 text-sm">+{more}</span>}
      </div>
      <p className="text-ink-400 text-sm">{detail}</p>
      <div className="mt-auto flex flex-wrap items-center gap-2">{actions}</div>
    </Card>
  );
}
