import { asPercentText } from "@/lib/agent/questions";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import { RecommendedTag } from "./RecommendedTag";
import { CHIP, FIELD, TEXT_INPUT } from "./styles";

type PercentInputProps = {
  label: string;
  suggestions: number[];
  recommended?: number;
  // The budget picked on the same card, to say what a percentage comes to
  budget?: number;
  text: string;
  error?: string;
  onText: (text: string) => void;
};

export function PercentInput({
  label,
  suggestions,
  recommended,
  budget,
  text,
  error,
  onText,
}: PercentInputProps) {
  const percent = Number(text.replace(",", "."));
  const shownError = text.trim() ? error : undefined;
  const comesTo =
    budget && !error ? formatAmount((budget * percent) / 100) : undefined;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        {suggestions.map(suggestion => (
          <button
            key={suggestion}
            type="button"
            aria-pressed={text === asPercentText(suggestion)}
            onClick={() => onText(asPercentText(suggestion))}
            className={cn(CHIP, "flex flex-col items-center gap-1 py-4")}
          >
            <span className="text-2xl tracking-tight">
              {asPercentText(suggestion)}%
            </span>
            {recommended === suggestion && <RecommendedTag />}
          </button>
        ))}
      </div>
      <div className={FIELD}>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-label={label}
          aria-invalid={Boolean(shownError)}
          placeholder="Your own number"
          value={text}
          onChange={event => onText(event.target.value)}
          className={TEXT_INPUT}
        />
        <span className="text-ink-400 text-xs">%</span>
      </div>
      {shownError && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {shownError}
        </p>
      )}
      {comesTo && (
        <p className="text-ink-400 text-xs tabular-nums">
          {comesTo} USDC of your budget
        </p>
      )}
    </div>
  );
}
