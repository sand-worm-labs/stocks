import { Money } from "@/components/Money/Money";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { Checkbox } from "@/components/ui/checkbox";
import type { Stock } from "@/types/markets";

type StockPickRowProps = {
  stock: Stock;
  checked: boolean;
  onToggle: () => void;
  // The picked category that already brings this stock in, which then can't be picked or dropped on its own
  includedWith?: string;
};

export function StockPickRow({
  stock: { symbol, name, price = 0, liquidity = 0 },
  checked,
  onToggle,
  includedWith,
}: StockPickRowProps) {
  return (
    <label className="hover:bg-hover-bg dark:hover:bg-sidebar-hover flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl p-2 transition-colors duration-200">
      <StockAvatar symbol={symbol} className="size-8" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className="text-ink-400 truncate text-xs">
          {symbol} ·{" "}
          {includedWith ? (
            `Included with ${includedWith}`
          ) : (
            <>
              <Money value={price} /> · <Money value={liquidity} compact /> liq.
            </>
          )}
        </span>
      </span>
      <Checkbox
        checked={checked}
        disabled={!!includedWith}
        onChange={onToggle}
        aria-label={`Pick ${name}`}
      />
    </label>
  );
}
