import {
  WRITER,
  WRITER_DESCRIPTION,
  WRITER_INSTRUCTIONS,
} from "../instructions/research-team";
import type { TokenBudget } from "../token-budget";
import type { Asking } from "./ask-for-object";
import { createSubAgent } from "./sub-agent";

const ROLE = {
  name: WRITER,
  description: WRITER_DESCRIPTION,
  instructions: WRITER_INSTRUCTIONS,
};

/// Writes up the researchers' notes, a link beside every claim. On the person's own model, as it is what they read.
export const createResearchWriter = (asking: Asking, budget: TokenBudget) =>
  createSubAgent(asking, ROLE, budget);
