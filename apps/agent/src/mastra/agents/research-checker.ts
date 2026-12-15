import {
  CHECKER,
  CHECKER_DESCRIPTION,
  CHECKER_INSTRUCTIONS,
} from "../instructions/research-team";
import type { TokenBudget } from "../token-budget";
import type { Asking } from "./ask-for-object";
import { createSubAgent, onLegworkModel } from "./sub-agent";

const ROLE = {
  name: CHECKER,
  description: CHECKER_DESCRIPTION,
  instructions: CHECKER_INSTRUCTIONS,
};

/// Says whether the researchers' notes answer the question, and what to look for next when they don't. On the legwork model.
export const createResearchChecker = (asking: Asking, budget: TokenBudget) =>
  createSubAgent(onLegworkModel(asking), ROLE, budget);
