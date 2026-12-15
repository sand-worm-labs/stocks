import type { Agent, DelegationConfig } from "@mastra/core/agent";

import {
  BUDGET_SPENT,
  CHECKER,
  NOTHING_HANDED_BACK,
  RESEARCHER,
  WRITER,
} from "../instructions/research-team";
import type { TokenBudget } from "../token-budget";
import type { Asking } from "./ask-for-object";
import { createResearchChecker } from "./research-checker";
import { createResearchWriter } from "./research-writer";
import { createResearcher, type WebReading } from "./researcher";

/// The sub-agents a lead hands research to: researchers, a checker and a writer. None without web search, as there is
/// nothing for them to read.
export function createResearchTeam(
  asking: Asking,
  web: WebReading | undefined,
  budget: TokenBudget
): Record<string, Agent> {
  if (!web) return {};

  return {
    [RESEARCHER]: createResearcher(asking, web, budget),
    [CHECKER]: createResearchChecker(asking, budget),
    [WRITER]: createResearchWriter(asking, budget),
  };
}

// The lead may name a step count or new instructions for a sub-agent when it hands work over. Neither is taken: the budget
// is the only limit, and each sub-agent keeps its own instructions. Mastra passes on neither when they are empty.
const KEEP_OWN = {
  proceed: true,
  modifiedMaxSteps: 0,
  modifiedInstructions: "",
};

function handOver(budget: TokenBudget) {
  if (budget.isSpent())
    return { proceed: false, rejectionReason: BUDGET_SPENT };
  return KEEP_OWN;
}

// A sub-agent that hands back nothing would read to the lead as one that found nothing to say
function sayWhenEmpty({
  success,
  result,
}: {
  success: boolean;
  result?: { text?: string };
}) {
  const isEmpty = success && !result?.text?.trim();
  return isEmpty ? { resultText: NOTHING_HANDED_BACK } : undefined;
}

/// How a lead hands work to its sub-agents for one message
export const delegationFor = (budget: TokenBudget): DelegationConfig => ({
  // A sub-agent is sent only what it is asked, not the whole conversation, which it doesn't need and would pay for
  messageFilter: () => [],
  // So the checker and the writer are handed the researchers' notes as they were written, not retold by the lead
  enableResultReferences: true,
  onDelegationStart: () => handOver(budget),
  onDelegationComplete: sayWhenEmpty,
});
