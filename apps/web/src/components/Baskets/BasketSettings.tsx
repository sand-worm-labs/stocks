import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  VISIBILITY_OPTIONS,
  WEIGHTING_HINT,
  WEIGHTING_OPTIONS,
  WHO_CAN_INVEST,
} from "@/constants/baskets";
import type { BasketForm } from "@/lib/baskets/form";

type BasketSettingsProps = {
  form: BasketForm;
  onChange: (changed: Partial<BasketForm>) => void;
};

const FIELD =
  "bg-block-surface border-field focus:border-primary placeholder:text-ink-300 h-10 w-full rounded-xl border px-3 text-sm outline-none";

export function BasketSettings({ form, onChange }: BasketSettingsProps) {
  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_9rem]">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Name
          <input
            value={form.name}
            onChange={event => onChange({ name: event.target.value })}
            maxLength={60}
            placeholder="AI leaders"
            className={FIELD}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Symbol
          <input
            value={form.symbol}
            onChange={event => {
              const letters = event.target.value.replace(/[^A-Za-z0-9]/g, "");
              onChange({ symbol: letters.toUpperCase() });
            }}
            maxLength={11}
            placeholder="AILEAD"
            className={FIELD}
          />
        </label>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Who can invest</span>
        <SegmentedControl
          label="Who can invest"
          options={VISIBILITY_OPTIONS}
          value={form.visibility}
          onChange={visibility => onChange({ visibility })}
        />
        <p className="text-ink-400 text-xs">
          {WHO_CAN_INVEST[form.visibility]}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Weights</span>
        <SegmentedControl
          label="Weights"
          options={WEIGHTING_OPTIONS}
          value={form.weighting}
          onChange={weighting => onChange({ weighting })}
        />
        <p className="text-ink-400 text-xs">{WEIGHTING_HINT[form.weighting]}</p>
      </div>
    </Card>
  );
}
