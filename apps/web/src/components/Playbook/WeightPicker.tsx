import { ChoiceChips } from "@/components/ui/choice-chips";
import { PARTS } from "@/lib/playbook/parts";
import type { ScorePart, ScoreWeights } from "@/types/playbook";

const CHOICES = [
  { value: 0, label: "Off" },
  { value: 1, label: "Counts" },
  { value: 2, label: "Twice" },
];

// How much each part counts towards a stock's one mark, kept out of the way until asked for
export function WeightPicker({
  weights,
  parts,
  onChange,
}: {
  weights: ScoreWeights;
  // The parts there are to choose for
  parts: ScorePart[];
  onChange: (part: ScorePart, weight: number) => void;
}) {
  return (
    <details className="text-xs">
      <summary className="text-ink-200 hover:text-ink-100 cursor-pointer font-medium">
        Choose what counts
      </summary>
      <dl className="mt-2 flex flex-col gap-2">
        {PARTS.filter(({ part }) => parts.includes(part)).map(
          ({ part, label, means }) => (
            <div key={part} className="flex flex-col gap-1">
              <dt className="text-ink-300">
                <span className="text-ink-100 font-medium">{label}</span>:{" "}
                {means}
              </dt>
              <dd>
                <ChoiceChips
                  label={`How much ${label} counts`}
                  choices={CHOICES}
                  value={weights[part]}
                  onChange={weight => onChange(part, weight)}
                />
              </dd>
            </div>
          )
        )}
      </dl>
    </details>
  );
}
