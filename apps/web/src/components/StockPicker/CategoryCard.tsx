import { Money } from "@/components/Money/Money";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import type { Stock, StockCategory } from "@/types/markets";

// How many of a category's logos fit on its card; the rest are counted
const SHOWN_LOGOS = 4;

type CategoryCardProps = {
  category: StockCategory;
  buyable: Stock[];
  liquidity: number;
  checked: boolean;
  onToggle: () => void;
};

export function CategoryCard({
  category,
  buyable,
  liquidity,
  checked,
  onToggle,
}: CategoryCardProps) {
  const hidden = buyable.length - SHOWN_LOGOS;

  return (
    <label
      className={cn(
        "border-border-secondary dark:border-border-tertiary hover:bg-hover-bg flex cursor-pointer flex-col gap-2 rounded-xl border p-3 transition-[border-color,box-shadow,background-color] duration-200",
        checked &&
          "border-primary ring-primary bg-primary/[0.03] dark:bg-primary/[0.06] ring-1"
      )}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="truncate text-sm font-medium">{category.label}</span>
        <Checkbox
          checked={checked}
          onChange={onToggle}
          aria-label={`Pick the whole ${category.label} category`}
        />
      </span>
      <span className="flex items-center gap-2">
        <span className="flex flex-none pl-2 *:-ml-2">
          {buyable.slice(0, SHOWN_LOGOS).map(({ symbol }) => (
            <StockAvatar
              key={symbol}
              symbol={symbol}
              className="ring-block-surface size-6 ring-2"
            />
          ))}
        </span>
        {hidden > 0 && <span className="text-ink-400 text-xs">+{hidden}</span>}
        <span className="text-ink-400 ml-auto truncate text-xs">
          {buyable.length} buyable
          {!!category.unavailable?.length &&
            ` · ${category.unavailable.length} not yet`}{" "}
          · <Money value={liquidity} compact /> liq.
        </span>
      </span>
    </label>
  );
}
