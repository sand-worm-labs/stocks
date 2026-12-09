import type { filterPicker } from "@/lib/markets/picker";

import { CategoryCard } from "./CategoryCard";

type CategoryListProps = {
  groups: ReturnType<typeof filterPicker>["categories"];
  picked: Set<string>;
  onToggle: (id: string) => void;
};

export function CategoryList({ groups, picked, onToggle }: CategoryListProps) {
  return (
    <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
      {groups.map(({ category, buyable, liquidity }) => (
        <CategoryCard
          key={category.id}
          category={category}
          buyable={buyable}
          liquidity={liquidity}
          checked={picked.has(category.id)}
          onToggle={() => onToggle(category.id)}
        />
      ))}
    </div>
  );
}
