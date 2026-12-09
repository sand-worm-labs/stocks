import { FactList } from "@/components/Token/FactList";
import { hasBasePool } from "@/lib/markets/stock";
import type { Stock } from "@/types/markets";

// Only the places we know of: a pool on Base itself, and one on our own test market
export function WhereToBuy({ stock }: { stock: Stock }) {
  const pool = stock.address
    ? `https://dexscreener.com/base/${stock.address}`
    : undefined;
  const onBase =
    hasBasePool(stock) && pool ? (
      <a
        href={pool}
        target="_blank"
        rel="noopener noreferrer"
        className="text-accent-ink dark:text-primary hover:underline"
      >
        See its pool
      </a>
    ) : (
      "No pool found"
    );
  const rows = [{ label: "Base", value: onBase }];
  if (!hasBasePool(stock))
    rows.push({
      label: "Sandworm test market (test money)",
      value: stock.isTestOnly ? "Add it to a strategy" : "Not there either",
    });

  return <FactList title="Where to buy" rows={rows} />;
}
