import { useState } from "react";
import { PiMagnifyingGlass } from "react-icons/pi";

import { TokenAvatar } from "@/components/Markets/TokenAvatar";
import { Checkbox } from "@/components/ui/checkbox";
import { MOST_STOCKS_PICKED } from "@/lib/agent/questions";
import { cn } from "@/lib/utils";
import type { QuestionOption } from "@/types/agent";

import { RecommendedTag } from "./RecommendedTag";
import { FIELD, TEXT_INPUT, TILE } from "./styles";

type StocksInputProps = {
  options: QuestionOption[];
  picked: string[];
  recommended: string[];
  onPicked: (symbols: string[]) => void;
};

const matches = ({ label, hint }: QuestionOption, search: string) =>
  `${label} ${hint ?? ""}`.toLowerCase().includes(search.trim().toLowerCase());

// One or more stocks on Base, found by ticker or company
export function StocksInput({
  options,
  picked,
  recommended,
  onPicked,
}: StocksInputProps) {
  const [search, setSearch] = useState("");
  const shown = options.filter(option => matches(option, search));
  const isFull = picked.length >= MOST_STOCKS_PICKED;

  const toggle = (symbol: string) => {
    if (picked.includes(symbol))
      return onPicked(picked.filter(each => each !== symbol));
    onPicked([...picked, symbol]);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className={FIELD}>
        <PiMagnifyingGlass aria-hidden="true" className="text-ink-400" />
        <input
          type="search"
          aria-label="Find a stock"
          placeholder="Find a company or ticker"
          value={search}
          onChange={event => setSearch(event.target.value)}
          className={TEXT_INPUT}
        />
        <span className="text-ink-400 text-xs tabular-nums">
          {picked.length} picked
        </span>
      </div>
      <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto p-0.5">
        {shown.map(({ value, label, hint }) => (
          <li key={value}>
            <label className={cn(TILE, "py-2.5")}>
              <Checkbox
                aria-label={`${label} ${hint ?? ""}`}
                checked={picked.includes(value)}
                disabled={isFull && !picked.includes(value)}
                onChange={() => toggle(value)}
              />
              <TokenAvatar symbol={value} className="size-8 flex-none" />
              <span className="text-sm font-medium">{label}</span>
              <span className="text-ink-400 min-w-0 flex-1 truncate text-xs">
                {hint}
              </span>
              {recommended.includes(value) && <RecommendedTag />}
            </label>
          </li>
        ))}
      </ul>
      {!shown.length && (
        <p className="text-ink-400 text-xs">Nothing on Base by that name.</p>
      )}
    </div>
  );
}
