import { FactList } from "@/components/Token/FactList";
import { isBuyable } from "@/lib/markets/stock";
import type { Stock } from "@/types/markets";

const testMarketAnswer = (hasTestPool: boolean | undefined) => {
  if (hasTestPool === undefined) return "Couldn't check just now";
  return hasTestPool ? "Has a pool" : "No pool";
};

// Only the places we can check: a pool on Base itself, and one on our own test market
export function WhereToBuy({
  stock,
  hasTestPool,
}: {
  stock: Stock;
  hasTestPool?: boolean;
}) {
  const pool = stock.address
    ? `https://dexscreener.com/base/${stock.address}`
    : undefined;
  const onBase =
    isBuyable(stock) && pool ? (
      <a
        href={pool}
        target="_blank"
        rel="noopener noreferrer"
        className="text-accent dark:text-primary hover:underline"
      >
        See its pool
      </a>
    ) : (
      "No pool found"
    );

  return (
    <div className="flex flex-col gap-2">
      <FactList
        title="Where to buy"
        rows={[
          { label: "Base", value: onBase },
          {
            label: "Sandworm test market (test money)",
            value: testMarketAnswer(hasTestPool),
          },
        ]}
      />
      {!isBuyable(stock) && (
        <p className="text-ink-400 text-xs leading-5">
          Strategies and baskets only take stocks with a pool on Base, so this
          one can&apos;t be added to them yet.
        </p>
      )}
    </div>
  );
}
