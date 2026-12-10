"use client";

import { useMemo, useState } from "react";
import { PiMagnifyingGlass } from "react-icons/pi";

import { useStartStrategy } from "@/components/Brief/useStartStrategy";
import { buttonVariants } from "@/components/Button/Button";
import { Card } from "@/components/ui/card";
import { EmptyResults } from "@/components/ui/empty-results";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { buildBriefFromPicks } from "@/lib/brief/fromPicks";
import { filterPicker } from "@/lib/markets/picker";
import type { Stock, StockCategory } from "@/types/markets";

import { CategoryList } from "./CategoryList";
import { PickBar } from "./PickBar";
import { StockGroups } from "./StockGroups";

type ListView = "categories" | "stocks";

const VIEWS: { value: ListView; label: string }[] = [
  { value: "categories", label: "Whole categories" },
  { value: "stocks", label: "Single stocks" },
];

type StockPickerProps = {
  stocks: Stock[];
  categories: StockCategory[];
  buyableCount: number;
};

const toggle = <T,>(set: Set<T>, item: T) => {
  const next = new Set(set);
  if (!next.delete(item)) next.add(item);
  return next;
};

export function StockPicker({
  stocks,
  categories,
  buyableCount,
}: StockPickerProps) {
  const { start, busy } = useStartStrategy();
  const [query, setQuery] = useState("");
  const [listView, setListView] = useState<ListView>("categories");
  const [pickedCategories, setPickedCategories] = useState(
    () => new Set<string>()
  );
  const [pickedStocks, setPickedStocks] = useState(() => new Set<string>());

  const view = useMemo(
    () => filterPicker(query, stocks, categories),
    [query, stocks, categories]
  );
  const isSearching = query.trim() !== "";
  // A search looks through both, so its matches are all listed whichever view was open
  const showsCategories = isSearching || listView === "categories";
  const showsStocks = isSearching || listView === "stocks";

  const toggleCategory = (id: string) =>
    setPickedCategories(current => toggle(current, id));
  const toggleStock = (symbol: string) =>
    setPickedStocks(current => toggle(current, symbol));

  const chosenCategories = categories.filter(({ id }) =>
    pickedCategories.has(id)
  );
  const picks = [
    ...chosenCategories.map(({ id, label }) => ({
      key: id,
      label: `${label} · all`,
      onRemove: () => toggleCategory(id),
    })),
    ...[...pickedStocks].map(symbol => ({
      key: symbol,
      label: symbol,
      onRemove: () => toggleStock(symbol),
    })),
  ];

  const clear = () => {
    setPickedCategories(new Set());
    setPickedStocks(new Set());
  };

  const startFromPicks = () => {
    const names = [...pickedStocks].map(
      symbol => stocks.find(stock => stock.symbol === symbol)?.name ?? symbol
    );
    const labels = chosenCategories.map(({ label }) => label);
    start(buildBriefFromPicks([...labels, ...names]));
  };

  return (
    <div className="flex flex-col gap-3">
      <SearchField
        value={query}
        onChange={setQuery}
        appearance="raised"
        label="Search stocks and categories"
        placeholder={`Search ${buyableCount} stocks you can buy on Base`}
      />

      <Card className="flex flex-col overflow-hidden">
        {!isSearching && (
          <div className="border-border-secondary dark:border-border-tertiary flex border-b p-3">
            <SegmentedControl
              label="Pick from"
              options={VIEWS}
              value={listView}
              onChange={setListView}
            />
          </div>
        )}

        {/* The list scrolls in here, so the page stays short however many stocks there are */}
        <div className="h-[clamp(10rem,calc(100dvh-35rem),26rem)] overflow-y-auto max-md:h-[clamp(12rem,calc(100dvh-39rem),26rem)]">
          {view.isEmpty ? (
            <EmptyResults
              icon={PiMagnifyingGlass}
              title={`No stocks matching "${query.trim()}"`}
              hint="Try a symbol like NVDAc, a company name, or a category like robotics."
              action={
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className={buttonVariants({
                    intent: "outline",
                    size: "sm",
                    className: "min-w-0 px-4",
                  })}
                >
                  Clear search
                </button>
              }
            />
          ) : (
            <>
              {showsCategories && (
                <CategoryList
                  groups={view.categories}
                  picked={pickedCategories}
                  onToggle={toggleCategory}
                />
              )}
              {showsStocks && (
                <StockGroups
                  groups={view.stockGroups}
                  categories={categories}
                  pickedCategories={pickedCategories}
                  pickedStocks={pickedStocks}
                  onToggle={toggleStock}
                />
              )}
            </>
          )}
        </div>

        <PickBar
          picks={picks}
          isBusy={busy}
          onClear={clear}
          onContinue={startFromPicks}
        />
      </Card>
    </div>
  );
}
