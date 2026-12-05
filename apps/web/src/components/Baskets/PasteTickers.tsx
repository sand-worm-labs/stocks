"use client";

import { useState } from "react";

import { buttonVariants } from "@/components/Button/Button";
import { readTickers } from "@/lib/baskets/form";
import type { PickableStock } from "@/types/baskets";

type PasteTickersProps = {
  stocks: PickableStock[];
  onAdd: (symbols: string[]) => void;
};

// A long list is quicker pasted than ticked
export function PasteTickers({ stocks, onAdd }: PasteTickersProps) {
  const [text, setText] = useState("");
  const [unknown, setUnknown] = useState<string[]>([]);

  const add = () => {
    const read = readTickers(text, stocks);
    onAdd(read.found);
    setUnknown(read.unknown);
    setText("");
  };

  return (
    <details className="text-sm">
      <summary className="text-link cursor-pointer font-medium">
        Paste a list of tickers
      </summary>
      <div className="mt-2 flex flex-col items-start gap-2">
        <textarea
          value={text}
          onChange={event => setText(event.target.value)}
          aria-label="Tickers to add"
          placeholder="NVDA, AAPL, MSFT"
          rows={3}
          className="bg-block-surface border-field focus:border-primary placeholder:text-ink-300 w-full rounded-xl border p-3 outline-none"
        />
        <button
          type="button"
          onClick={add}
          disabled={!text.trim()}
          className={buttonVariants({
            intent: "outline",
            size: "compact",
            className: "disabled:opacity-50",
          })}
        >
          Add these
        </button>
        {unknown.length > 0 && (
          <p role="status" className="text-ink-400">
            Can&apos;t be bought on Base: {unknown.slice(0, 20).join(", ")}
            {unknown.length > 20 && ` and ${unknown.length - 20} more`}
          </p>
        )}
      </div>
    </details>
  );
}
