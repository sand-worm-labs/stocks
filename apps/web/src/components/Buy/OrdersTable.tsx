import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { formatAmount } from "@/lib/format";
import type { ReviewOrder } from "@/lib/money/review";
import { cn } from "@/lib/utils";

const CELL =
  "border-border-secondary dark:border-border-tertiary border-t py-2.5 text-right tabular-nums";

const HEADINGS = ["Spend", "You get", "At least", "Price impact"];

// A phone has room for the first two; the other two are said under "You get" instead, as they matter before buying
const WIDE_ONLY = "max-sm:hidden";
const WIDE_HEADINGS = new Set(["At least", "Price impact"]);

export function OrdersTable({ orders }: { orders: ReviewOrder[] }) {
  return (
    // The dialog it sits in is a column that scrolls: without `shrink-0` this box is squeezed to a sliver on a short screen
    <div className="shrink-0 overflow-x-auto">
      <table className="w-full border-collapse text-[13px] sm:min-w-[460px]">
        <thead>
          <tr className="text-ink-400 text-xs font-medium">
            <th scope="col" className="pb-1.5 text-left font-medium">
              Buy
            </th>
            {HEADINGS.map(heading => (
              <th
                key={heading}
                scope="col"
                className={cn(
                  "pb-1.5 text-right font-medium",
                  WIDE_HEADINGS.has(heading) && WIDE_ONLY
                )}
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {orders.map(({ symbol, spend, receive, minimum, impact }) => (
            <tr key={symbol}>
              <td className="border-border-secondary dark:border-border-tertiary border-t py-2.5">
                <span className="flex items-center gap-2 text-xs">
                  <StockAvatar symbol={symbol} className="size-[22px]" />
                  {symbol}
                </span>
              </td>
              <td className={CELL}>{formatAmount(spend)} USDC</td>
              <td className={CELL}>
                {receive.toFixed(4)}
                <span className="text-ink-400 block text-xs sm:hidden">
                  at least {minimum.toFixed(4)} · {(impact * 100).toFixed(2)}%
                  impact
                </span>
              </td>
              <td className={cn(CELL, WIDE_ONLY, "text-ink-200")}>
                {minimum.toFixed(4)}
              </td>
              <td
                className={cn(
                  CELL,
                  WIDE_ONLY,
                  "text-emerald-700 dark:text-emerald-400"
                )}
              >
                {(impact * 100).toFixed(2)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
