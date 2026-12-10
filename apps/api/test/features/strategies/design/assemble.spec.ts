import { INCLUDE_ROW } from "@/features/strategies/brief/follow-up";
import { assembleDesign } from "@/features/strategies/design/assemble";

import { market } from "../../../support/pipeline-fixtures";

// The AI came back with no stocks, though the theme it named has some
const draft = {
  name: "Robotics",
  rules: [],
  include: ["Robotics"],
  avoid: [],
  by: "ai" as const,
  note: "Base has nothing for that yet.",
};

describe("a design whose AI chose no stocks", () => {
  it("never says there are none while holding the ones its theme names", () => {
    const design = assembleDesign("Grow with robotics", draft, market);

    const include = design.summary.find(({ label }) => label === INCLUDE_ROW);
    expect(include?.value).toBe("Robotics");
    expect(design.assumption).not.toMatch(/nothing/i);
    expect(design.focus?.symbols).toContain("NVDAc");
  });

  it("still says so when there really are none", () => {
    const design = assembleDesign(
      "Grow with oil",
      { ...draft, include: ["oil"] },
      market
    );

    const include = design.summary.find(({ label }) => label === INCLUDE_ROW);
    expect(include?.value).toBe("No stocks (nothing on Base for oil)");
    expect(design.assumption).toMatch(/nothing/i);
  });
});
