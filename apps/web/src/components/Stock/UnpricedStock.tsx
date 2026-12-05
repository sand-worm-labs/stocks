import { Address } from "@/components/Address/Address";
import { BackLink } from "@/components/BackLink/BackLink";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { FactList } from "@/components/Token/FactList";
import { Badge } from "@/components/ui/badge";
import { Tag } from "@/components/ui/tag";
import { isBuyable } from "@/lib/markets/stock";
import type { Stock } from "@/types/markets";

import { WhereToBuy } from "./WhereToBuy";

// The page of a stock we list that has no market price to draw: what it is, and where it can be bought
export function UnpricedStock({ stock }: { stock: Stock }) {
  const { symbol, name, description, sector, industry, address } = stock;
  const about = [
    ...(sector ? [{ label: "Sector", value: sector }] : []),
    ...(industry ? [{ label: "Industry", value: industry }] : []),
    ...(address
      ? [
          {
            label: "Contract",
            value: <Address value={address} kind="token" />,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <BackLink route="markets" />
      <div className="flex items-center gap-4">
        <StockAvatar symbol={symbol} className="size-14 text-base" />
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-medium">{name}</h1>
            <Tag>{symbol}</Tag>
          </div>
          {stock.isTestOnly && (
            <Badge tone="warning">Test money only: no pool on Base</Badge>
          )}
          {!isBuyable(stock) && (
            <Badge tone="warning">Can&apos;t be bought yet: no pool</Badge>
          )}
        </div>
      </div>
      <p className="text-ink-400 text-sm leading-6">
        There is no price history or trades to show for this token yet.
      </p>
      {description && <p className="text-sm leading-6">{description}</p>}
      <WhereToBuy stock={stock} />
      {!!about.length && <FactList title="About" rows={about} />}
    </div>
  );
}
