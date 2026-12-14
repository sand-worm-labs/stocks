import { PARTS } from "@/lib/playbook/parts";
import { cn } from "@/lib/utils";
import type { ScoreWeights, StockMeasure } from "@/types/playbook";

import { hasDetails, ScoreDetails } from "./ScoreDetails";

// One stock's mark and the parts it is made of, opening to what each was read from
export function ScoreRow({
  stock,
  weights,
}: {
  stock: StockMeasure;
  weights: ScoreWeights;
}) {
  const { symbol, scorecard } = stock;
  const { score, parts } = scorecard;
  const marked = PARTS.filter(({ part }) => parts[part] !== undefined);

  return (
    <li className="border-border-secondary dark:border-border-tertiary rounded-xl border p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{symbol}</span>
        {score === undefined ? (
          <span className="text-ink-400 text-xs">Not enough to mark</span>
        ) : (
          <span className="text-lg font-medium tabular-nums">
            {Math.round(score)}
            <span className="text-ink-400 text-xs font-normal"> / 100</span>
          </span>
        )}
      </div>
      {marked.length > 0 && (
        <dl className="mt-2 flex flex-col gap-1">
          {marked.map(({ part, label }) => (
            <div
              key={part}
              className={cn(
                "flex items-center gap-2 text-xs",
                !weights[part] && "opacity-50"
              )}
            >
              <dt className="text-ink-300 w-20 flex-none">
                {label}
                {!weights[part] && " (off)"}
              </dt>
              <span
                aria-hidden="true"
                className="bg-inputBg h-1.5 flex-1 overflow-hidden rounded-full"
              >
                <span
                  className="bg-primary block h-full"
                  style={{ width: `${parts[part]}%` }}
                />
              </span>
              <dd className="w-8 flex-none text-right tabular-nums">
                {Math.round(parts[part]!)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {hasDetails(stock) && (
        <details className="mt-2 text-xs">
          <summary className="text-ink-400 hover:text-ink-100 cursor-pointer">
            What it was read from
          </summary>
          <ScoreDetails stock={stock} />
        </details>
      )}
    </li>
  );
}
