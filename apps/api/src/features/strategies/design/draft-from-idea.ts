import { analyzeBrief } from "@/features/strategies/brief/analyze"
import { namedBy } from "@/features/strategies/brief/idea-coverage"
import type { RuleSpec } from "@/features/strategies/rules/spec"
import type { DesignDraft } from "./pipeline.types"
import { generatedName } from "./strategy-name"

// How long a strategy that hit its loss limit stays in cash, in trading days
export const STOP_PAUSE_DAYS = 63

/// A draft read from the idea's words by fixed rules, with no model: what the design falls back on when the person's AI can't be reached.
/// Only what the idea says becomes a rule. What it leaves out is for the person to set, so nothing is in force that they didn't choose.
export function draftFromIdea(brief: string): DesignDraft {
  const { fields } = analyzeBrief(brief)
  const loss = fields.loss?.value
  const rules: RuleSpec[] = [
    ...(fields.budget ? [{ type: "budget", amount: fields.budget.value } as const] : []),
    ...(fields.maxPerStock ? [{ type: "max-weight", limit: fields.maxPerStock.value / 100 } as const] : []),
    ...(fields.minLiquidity ? [{ type: "min-liquidity", amount: fields.minLiquidity } as const] : []),
    ...(fields.askBeforeBuying ? [{ type: "approval" } as const] : []),
    ...(loss ? [{ type: "portfolio-stop", limit: loss / 100, pause: STOP_PAUSE_DAYS } as const] : []),
  ]
  const notSet = [
    !fields.budget && "a budget",
    !fields.maxPerStock && "a limit for one stock",
    !fields.minLiquidity && "a liquidity floor",
    !loss && "a loss limit",
  ].filter(Boolean)

  return {
    name: generatedName(brief),
    rules,
    goal: fields.goal?.value,
    horizon: fields.horizon?.value,
    include: namedBy(brief),
    avoid: fields.avoid.items,
    by: "rules",
    note: notSet.length
      ? `Your idea didn't set ${notSet.join(", ")}. Set the rules yourself; nothing is assumed.`
      : "I read everything in your idea as written.",
  }
}
