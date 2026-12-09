import { type filterPicker, togglePick } from "@/lib/markets/picker";
import type { StockCategory } from "@/types/markets";

import { StockPickRow } from "./StockPickRow";

type StockGroupsProps = {
  groups: ReturnType<typeof filterPicker>["stockGroups"];
  categories: StockCategory[];
  pickedCategories: Set<string>;
  pickedStocks: Set<string>;
  onToggle: (symbol: string) => void;
};

// The single stocks under their categories. A category's name stays at the top while its stocks scroll under it.
export function StockGroups({
  groups,
  categories,
  pickedCategories,
  pickedStocks,
  onToggle,
}: StockGroupsProps) {
  return groups.map(({ category, shown }) => (
    <div key={category.id}>
      <h3 className="bg-block-surface text-ink-400 sticky top-0 z-10 px-4 py-2 text-xs font-medium">
        {category.label} · {shown.length}
      </h3>
      <div className="grid grid-cols-1 gap-x-2 px-2 pb-1 sm:grid-cols-2">
        {shown.map(stock => {
          const via = togglePick(stock.symbol, categories, pickedCategories);
          return (
            <StockPickRow
              key={stock.symbol}
              stock={stock}
              checked={!!via || pickedStocks.has(stock.symbol)}
              includedWith={via?.label}
              onToggle={() => onToggle(stock.symbol)}
            />
          );
        })}
      </div>
    </div>
  ));
}
