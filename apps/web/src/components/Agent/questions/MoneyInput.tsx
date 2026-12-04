import { UsdcMark } from "@/components/UsdcMark/UsdcMark";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import { CHIP, FIELD } from "./styles";

type MoneyInputProps = {
  label: string;
  currency: string;
  min: number;
  max?: number;
  suggestions: number[];
  // What the wallet holds; missing when there is no wallet or it can't be read
  balance?: number;
  text: string;
  error?: string;
  onText: (text: string) => void;
};

// An amount of money: the coin, the field, quick amounts, and what the wallet holds. More than the wallet holds is allowed, as nothing
// moves yet, and said.
export function MoneyInput({
  label,
  currency,
  min,
  max,
  suggestions,
  balance,
  text,
  error,
  onText,
}: MoneyInputProps) {
  const amount = Number(text.replace(/,/g, ""));
  const mostNow = Math.min(balance ?? 0, max ?? Number.MAX_SAFE_INTEGER);
  const isOverBalance = balance !== undefined && !error && amount > balance;
  // Said once something is typed: an empty field is not yet wrong
  const shownError = text.trim() ? error : undefined;

  return (
    <div className="flex flex-col gap-3">
      <div className={cn(FIELD, "px-4")}>
        <UsdcMark className="size-8 flex-none" />
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-label={label}
          aria-invalid={Boolean(shownError)}
          placeholder="0.00"
          value={text}
          onChange={event => onText(event.target.value)}
          className="h-20 w-full min-w-0 flex-1 bg-transparent text-4xl font-medium tracking-tight tabular-nums outline-none"
        />
        <span className="text-ink-400 text-xs">{currency}</span>
        {mostNow >= min && (
          <button
            type="button"
            // Rounded down, so it is never a cent more than is there
            onClick={() => onText((Math.floor(mostNow * 100) / 100).toFixed(2))}
            className="bg-mark-soft text-mark rounded-full px-3 py-1 text-xs font-medium"
          >
            Max
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {suggestions.map(suggestion => (
          <button
            key={suggestion}
            type="button"
            aria-pressed={amount === suggestion}
            onClick={() => onText(String(suggestion))}
            className={CHIP}
          >
            {suggestion.toLocaleString("en-US")}
          </button>
        ))}
      </div>
      {balance !== undefined && (
        <p className="text-ink-400 text-xs tabular-nums">
          Balance {formatAmount(balance)} {currency}
        </p>
      )}
      {shownError && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {shownError}
        </p>
      )}
      {balance === 0 && (
        <p className="text-ink-400 text-xs">
          Your wallet has no {currency} yet. You can get some with Test USDC at
          the top of the page.
        </p>
      )}
      {isOverBalance && balance > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          That is more than your wallet holds. You can add more before you buy.
        </p>
      )}
    </div>
  );
}
