import { FIELD, TEXT_INPUT } from "@/components/Agent/questions/styles";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { SHORT_PERIOD_DAYS } from "@/lib/backtest/choices";
import type { TestChoices, TestPlan } from "@/types/backtest-plan";

import { NumberField } from "./NumberField";
import { toFraction, toPercent } from "./percent";
import { SettingRow } from "./SettingRow";

const PERIODS = [
  { value: 90, label: "90 days" },
  { value: 365, label: "1 year" },
  { value: 1095, label: "3 years" },
  { value: 1825, label: "5 years" },
];
const NONE = 0;
const SPLITS = [
  { value: "equal", label: "Equal parts" },
  { value: "volatility", label: "Less in what swings more" },
] as const;
const LOSS_LIMITS = [0.1, 0.2, 0.3];

export type SettingsProps = {
  plan: TestPlan;
  choices: TestChoices;
  onChange: (next: TestChoices) => void;
};

// The offered limits, and the one that is set when it is none of them, so what is set always shows
function listLimits(set?: number) {
  const offered = set === undefined ? LOSS_LIMITS : [...LOSS_LIMITS, set];
  const limits = [...new Set(offered)].toSorted((a, b) => a - b);
  return [
    { value: NONE, label: "None" },
    ...limits.map(limit => ({
      value: limit,
      label: `${Math.round(limit * 100)}%`,
    })),
  ];
}

// The things anyone may want to change before a test: how long it covers, how much they would accept losing and how the money is split.
// With all settings open, the first two also take any figure.
export function MainSettings({
  plan,
  choices,
  onChange,
  isShowingAll,
}: SettingsProps & { isShowingAll: boolean }) {
  const { settings, lossLimit } = choices;
  const periodDays = settings.periodDays ?? plan.standard.periodDays;
  const isShort = periodDays < SHORT_PERIOD_DAYS;
  const isPeriodChosen = Boolean(settings.periodDays || settings.endDate);
  const change = (next: Partial<typeof settings>) =>
    onChange({ ...choices, settings: { ...settings, ...next } });

  return (
    <>
      <SettingRow
        label="Period"
        by={isPeriodChosen ? "you" : "standard"}
        why={isShort ? plan.why.shortPeriod : plan.why.period}
        isWarning={isShort}
      >
        <ChoiceChips
          label="Period"
          choices={PERIODS}
          value={periodDays}
          onChange={days => change({ periodDays: days })}
        />
        {isShowingAll && (
          <div className="flex flex-wrap items-center gap-2">
            <NumberField
              label="Days tested"
              value={settings.periodDays}
              onChange={days => change({ periodDays: days })}
              placeholder={String(plan.standard.periodDays)}
              unit="days"
            />
            <span className="text-ink-400 text-xs">up to</span>
            <label className={FIELD}>
              <input
                type="date"
                aria-label="End date, the latest price when empty"
                title="Left empty, the test ends at the latest price"
                max={new Date().toISOString().slice(0, 10)}
                value={settings.endDate ?? ""}
                onChange={event =>
                  change({ endDate: event.target.value || undefined })
                }
                className={TEXT_INPUT}
              />
            </label>
          </div>
        )}
      </SettingRow>
      <SettingRow
        label="Loss limit"
        by={lossLimit === undefined ? "none set" : "you"}
        why={plan.why.lossLimit}
      >
        <ChoiceChips
          label="Loss limit"
          choices={listLimits(lossLimit)}
          value={lossLimit ?? NONE}
          onChange={limit =>
            onChange({ ...choices, lossLimit: limit || undefined })
          }
        />
        {isShowingAll && (
          <NumberField
            label="Your own loss limit"
            value={toPercent(lossLimit)}
            onChange={percent =>
              onChange({ ...choices, lossLimit: toFraction(percent) })
            }
            placeholder="None"
            unit="%"
          />
        )}
      </SettingRow>
      {plan.stocks.length > 1 && (
        <SettingRow
          label="Split"
          by={choices.split ? "you" : "standard"}
          why={plan.why.split}
        >
          <ChoiceChips
            label="Split"
            choices={[...SPLITS]}
            value={choices.split ?? "equal"}
            onChange={split =>
              onChange({
                ...choices,
                split: split === "equal" ? undefined : split,
              })
            }
          />
        </SettingRow>
      )}
    </>
  );
}
