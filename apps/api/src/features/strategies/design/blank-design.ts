import { buildEqualStrategy } from "./assemble";
import type { Design } from "./pipeline.types";

// What a strategy is called while its design is still being written
export const DESIGNING_NAME = "New strategy";

/// The empty design a strategy starts with when it is designed in front of the person: no name of its own, no rules and no stocks yet.
/// The design that is written replaces all of it (finishDesign).
export function createBlankDesign(): Design {
  return {
    name: DESIGNING_NAME,
    rules: [],
    focus: { by: "ai", include: [], avoid: [], symbols: [] },
    budget: 0,
    strategy: buildEqualStrategy(DESIGNING_NAME, []),
    summary: [],
    assumption: "",
  };
}
