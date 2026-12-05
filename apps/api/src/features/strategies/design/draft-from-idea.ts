import { analyzeBrief } from "@/features/strategies/brief/analyze";
import { findNamedItems } from "@/features/strategies/brief/idea-coverage";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { DesignDraft } from "./pipeline.types";
import { generateName } from "./strategy-name";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// How long a strategy that hit its loss limit stays in cash, in trading days
export const STOP_PAUSE_DAYS = 63;

/// A draft read from the idea's words by fixed rules, with no model: what the design falls back on when the person's AI can't be reached.
/// Only what the idea says becomes a rule. What it leaves out is for the person to set, so nothing is in force that they didn't choose.
export function draftFromIdea(brief: string): DesignDraft {
  const { fields } = analyzeBrief(brief);
  const loss = fields.loss?.value;
  const rules: RuleSpec[] = [
    ...(fields.budget
      ? [{ type: RULE_TYPE.budget, amount: fields.budget.value } as const]
      : []),
    ...(fields.maxPerStock
      ? [
          {
            type: RULE_TYPE.maxWeight,
            limit: fields.maxPerStock.value / 100,
          } as const,
        ]
      : []),
    ...(fields.minLiquidity
      ? [{ type: RULE_TYPE.minLiquidity, amount: fields.minLiquidity } as const]
      : []),
    ...(fields.askBeforeBuying ? [{ type: RULE_TYPE.approval } as const] : []),
    ...(loss
      ? [
          {
            type: RULE_TYPE.portfolioStop,
            limit: loss / 100,
            pause: STOP_PAUSE_DAYS,
          } as const,
        ]
      : []),
  ];

  return {
    name: generateName(brief),
    rules,
    goal: fields.goal?.value,
    horizon: fields.horizon?.value,
    include: findNamedItems(brief),
    avoid: fields.avoid.items,
    by: "rules",
  };
}
