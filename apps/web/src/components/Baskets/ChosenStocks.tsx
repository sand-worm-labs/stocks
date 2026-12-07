import { PiX } from "react-icons/pi";

import { Card } from "@/components/ui/card";
import { MAX_BASKET_STOCKS } from "@/constants/baskets";
import { BasketForm, getWeight } from "@/lib/baskets/form";
import type { PickableStock } from "@/types/baskets";

type ChosenStocksProps = {
  form: BasketForm;
  // The stocks that can be bought now, by symbol
  onOffer: Map<string, PickableStock>;
  onChange: (changed: Partial<BasketForm>) => void;
};

// Each stock's share as it will be, for the weights the screen can know: by liquidity it moves with the pools
function shareText(form: BasketForm, symbol: string, total: number) {
  if (form.weighting === "liquidity" || !total) return "";
  const weight = form.weighting === "equal" ? 1 : getWeight(form, symbol);
  return `${((weight / total) * 100).toFixed(2)}%`;
}

export function ChosenStocks({ form, onOffer, onChange }: ChosenStocksProps) {
  const { symbols, weighting, weights } = form;
  const total =
    weighting === "custom"
      ? symbols.reduce((sum, symbol) => sum + getWeight(form, symbol), 0)
      : symbols.length;

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="border-border-secondary flex items-center justify-between gap-3 border-b p-4">
        <h2 className="text-base font-medium">
          In the basket{" "}
          <span className="text-ink-400 text-sm tabular-nums">
            {symbols.length} of {MAX_BASKET_STOCKS}
          </span>
        </h2>
        {symbols.length > 0 && (
          <button
            type="button"
            onClick={() => onChange({ symbols: [] })}
            className="text-ink-400 hover:text-ink-100 text-xs font-medium"
          >
            Clear all
          </button>
        )}
      </div>
      {!symbols.length ? (
        <p className="text-ink-400 p-6 text-center text-sm">
          Ask the agent, or pick stocks from the list.
        </p>
      ) : (
        <ul className="max-h-[60vh] overflow-y-auto">
          {symbols.map(symbol => (
            <li
              key={symbol}
              className="border-border-secondary flex items-center gap-3 border-b px-4 py-2 text-sm last:border-b-0"
            >
              <span className="font-medium">{symbol}</span>
              <span className="text-ink-400 min-w-0 flex-1 truncate text-xs">
                {onOffer.get(symbol)?.name ?? "Can't be bought now: remove it"}
              </span>
              {weighting === "custom" && (
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={weights[symbol] ?? "1"}
                  onChange={event =>
                    onChange({
                      weights: { ...weights, [symbol]: event.target.value },
                    })
                  }
                  aria-label={`Weight of ${symbol}`}
                  className="bg-block-surface border-field focus:border-primary h-8 w-20 rounded-lg border px-2 text-right text-sm outline-none"
                />
              )}
              <span className="text-ink-400 w-14 text-right text-xs tabular-nums">
                {shareText(form, symbol, total)}
              </span>
              <button
                type="button"
                aria-label={`Remove ${symbol}`}
                onClick={() =>
                  onChange({ symbols: symbols.filter(each => each !== symbol) })
                }
                className="text-ink-300 hover:text-ink-100"
              >
                <PiX size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
