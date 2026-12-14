import { ChoiceChips } from "@/components/ui/choice-chips";

import type { SettingsProps } from "./MainSettings";
import { HeldSetting } from "./MethodSettings";
import { NumberField } from "./NumberField";
import { toFraction, toPercent } from "./percent";
import { SettingRow } from "./SettingRow";

const UNSEEN = [
  { value: "none", label: "Use all of it" },
  { value: "latest", label: "Keep the latest 30% unseen" },
];

const REBALANCES = [
  { value: 5, label: "Weekly" },
  { value: 21, label: "Monthly" },
  { value: 63, label: "Quarterly" },
  { value: 252, label: "Yearly" },
];

// Everything else the test can be told, for those who want the say
export function AllSettings({ plan, choices, onChange }: SettingsProps) {
  const { settings, lossLimit, pauseDays, maxWeight } = choices;
  const { standard, why, hasSchedule } = plan;
  const change = (next: Partial<typeof settings>) =>
    onChange({ ...choices, settings: { ...settings, ...next } });

  return (
    <div className="border-border-secondary dark:border-border-tertiary flex flex-col gap-4 border-t pt-4">
      {plan.stocks.length > 1 && (
        <HeldSetting plan={plan} choices={choices} onChange={onChange} />
      )}
      <SettingRow
        label="Unseen period"
        by={settings.holdBack ? "you" : "standard"}
        why={why.holdBack}
      >
        <ChoiceChips
          label="Unseen period"
          choices={UNSEEN}
          value={settings.holdBack ? "latest" : "none"}
          onChange={kept =>
            change({ holdBack: kept === "latest" || undefined })
          }
        />
      </SettingRow>
      <SettingRow
        label="Rebalanced"
        by={
          hasSchedule
            ? "your rules"
            : settings.rebalanceDays
              ? "you"
              : "standard"
        }
        why={why.rebalance}
      >
        {!hasSchedule && (
          <ChoiceChips
            label="Rebalanced"
            choices={REBALANCES}
            value={settings.rebalanceDays ?? standard.rebalanceDays}
            onChange={rebalanceDays => change({ rebalanceDays })}
          />
        )}
      </SettingRow>
      <SettingRow
        label="Slippage"
        by={settings.slippage === undefined ? "standard" : "you"}
        why={why.cost}
      >
        <NumberField
          label="Slippage"
          value={toPercent(settings.slippage)}
          onChange={percent => change({ slippage: toFraction(percent) })}
          placeholder={String(toPercent(standard.slippage))}
          unit="%"
          step={0.05}
        />
      </SettingRow>
      <SettingRow
        label="Most in one stock"
        by={maxWeight === undefined ? "no limit" : "you"}
        why={why.maxWeight}
      >
        <NumberField
          label="Most in one stock"
          value={toPercent(maxWeight)}
          onChange={percent =>
            onChange({ ...choices, maxWeight: toFraction(percent) })
          }
          placeholder="No limit"
          unit="%"
        />
      </SettingRow>
      {lossLimit !== undefined && (
        <SettingRow
          label="Wait after the loss limit"
          by={pauseDays === undefined ? "standard" : "you"}
          why={why.pause}
        >
          <NumberField
            label="Wait after the loss limit"
            value={pauseDays}
            onChange={next => onChange({ ...choices, pauseDays: next })}
            placeholder={String(standard.pauseDays)}
            unit="trading days"
          />
        </SettingRow>
      )}
    </div>
  );
}
