import {
  confirmRules,
  removeRule,
  rerunBacktest,
  setRule,
} from "@/lib/strategies/client";
import type { TestChoices, TestPlan } from "@/types/backtest-plan";

import { listRuleChanges } from "./choices";

/// Saves the rules the card changed, then runs the backtest. Changed rules are confirmed anew, as their own version; the same rules with
/// other settings are only run again.
export async function runBacktest(
  id: string,
  plan: TestPlan,
  choices: TestChoices
) {
  const { set, remove, isChanged } = listRuleChanges(plan, choices);
  // One after the other: each is saved on top of the last
  for (const type of remove) await removeRule(id, type);
  for (const rule of set) await setRule(id, rule);
  if (plan.mode === "first" || isChanged)
    return confirmRules(id, choices.settings);
  return rerunBacktest(id, choices.settings);
}
