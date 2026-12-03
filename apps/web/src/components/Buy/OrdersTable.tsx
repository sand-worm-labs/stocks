import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { formatAmount } from "@/lib/format";
import type { ReviewOrder } from "@/lib/money/review";
import { cn } from "@/lib/utils";

const CELL =
  "border-border-secondary dark:border-border-tertiary border-t py-2.5 text-right tabular-nums";

const HEADINGS = ["Spend", "You get", "At least", "Price impact"];

export function OrdersTable({ orders }: { orders: ReviewOrder[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[460px] border-collapse text-[13px]">
        <thead>
          <tr className="text-ink-400 text-xs font-medium">
            <th scope="col" className="pb-1.5 text-left font-medium">
              Buy
            </th>
            {HEADINGS.map(heading => (
              <th
                key={heading}
                scope="col"
                className="pb-1.5 text-right font-medium"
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
              <td className={CELL}>{receive.toFixed(4)}</td>
              <td className={cn(CELL, "text-ink-200")}>{minimum.toFixed(4)}</td>
              <td
                className={cn(CELL, "text-emerald-700 dark:text-emerald-400")}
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
