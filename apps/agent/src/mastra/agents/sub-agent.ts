import type { ToolsInput } from "@mastra/core/agent";

import { providerOptionsFor } from "../model";
import type { TokenBudget } from "../token-budget";
import { answererFor, type Asking } from "./ask-for-object";

// Who a sub-agent is: `description` is what the lead reads when choosing whom to hand work to
export type SubAgentRole = {
  name: string;
  description: string;
  instructions: string;
};

/// The same asking on the cheaper legwork model, so the person's own pick is kept for the work they read
export const onLegworkModel = (asking: Asking): Asking => ({
  ...asking,
  run: { ...asking.run, model: asking.config.legworkModel },
});

/// An agent the lead hands work to, on the model it is asked on, spending from the same budget as the lead. Mastra doesn't pass
/// the lead's options on, so the budget and the person's provider options are the sub-agent's own defaults.
export const createSubAgent = (
  asking: Asking,
  role: SubAgentRole,
  budget: TokenBudget,
  tools: ToolsInput = {}
) =>
  answererFor(asking, role, tools, {
    ...budget.limits,
    providerOptions: providerOptionsFor(asking.run),
  });
