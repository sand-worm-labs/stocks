import { Scorecard } from "@/components/Playbook/Scorecard";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { type Ranking, readsAccounts } from "@/lib/rules/method-words";

import type { ScorePart } from "@/types/playbook";

import type { SettingsProps } from "./MainSettings";
import { NumberField } from "./NumberField";
import { SettingRow } from "./SettingRow";

const ALL = "all";
const RANKINGS: { value: Ranking | typeof ALL; label: string }[] = [
  { value: ALL, label: "All of them" },
  { value: "momentum", label: "Best 12 months" },
  { value: "trend", label: "Above their trend" },
  { value: "volatility", label: "Calmest" },
  { value: "quality", label: "Most profitable" },
  { value: "value", label: "Cheapest for earnings" },
  { value: "score", label: "Best score" },
];
const TESTED_PARTS: ScorePart[] = ["price", "business", "value"];
const USUAL_COUNT = 3;

// Which of its stocks a strategy holds: all of them, or the best by a measure of their past prices or their companies' accounts, ranked
// again at each rebalance
export function HeldSetting({ plan, choices, onChange }: SettingsProps) {
  const { pick } = choices;
  // A ranking has to leave at least one out
  const most = plan.stocks.length - 1;

  const rank = (by: Ranking | typeof ALL) => {
    if (by === ALL) return onChange({ ...choices, pick: undefined });
    const count = pick?.count ?? Math.min(USUAL_COUNT, most);
    onChange({ ...choices, pick: { by, count } });
  };
  const isByScore = pick?.by === "score";
  // What counts is part of the ranking itself, so it is set on the rule that will be tested
  const weigh = (part: ScorePart, weight: number) => {
    if (!pick) return;
    const weights = { ...pick.weights, [part]: weight };
    onChange({ ...choices, pick: { ...pick, weights } });
  };

  return (
    <SettingRow
      label="Stocks held"
      by={pick ? "you" : "standard"}
      why={plan.why.pick}
    >
      <ChoiceChips
        label="Stocks held"
        choices={RANKINGS}
        value={pick?.by ?? ALL}
        onChange={rank}
      />
      {pick && (
        <NumberField
          label="How many to hold"
          value={pick.count}
          onChange={count =>
            onChange({
              ...choices,
              pick: { ...pick, count: Math.min(count ?? most, most) },
            })
          }
          placeholder={String(Math.min(USUAL_COUNT, most))}
          unit={`of ${plan.stocks.length}`}
        />
      )}
      {pick && readsAccounts(pick) && (
        <p className="text-ink-400 text-xs">
          Read from each company&apos;s SEC filings, as they stood on each date.
          {isByScore
            ? " A stock with none to read is marked on its price alone."
            : " A stock with none to read is never picked."}
        </p>
      )}
      {isByScore && (
        <p className="text-ink-400 text-xs">
          The test marks price, business and value only. Who bought and what was
          in the news can&apos;t be read back far enough to test.
        </p>
      )}
      {isByScore ? (
        <Scorecard
          symbols={plan.stocks}
          weights={{ ...pick.weights, insiders: 0, news: 0 }}
          onWeight={weigh}
          parts={TESTED_PARTS}
        />
      ) : (
        <Scorecard symbols={plan.stocks} />
      )}
    </SettingRow>
  );
}
