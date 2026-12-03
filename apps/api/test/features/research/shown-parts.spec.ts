import { isShownPart } from "@/features/research/shown-parts";

const cell = (title: string, blockType?: string) =>
  ({ type: "action", state: "ran", title, blockType }) as const;

describe("what is shown of a research run", () => {
  it("leaves out the code that only gets things ready", () => {
    for (const title of [
      "Setup: prices",
      "Set up the theme",
      "Imports",
      "Load daily prices",
      "Helper functions",
    ])
      expect(isShownPart(cell(title, "python"))).toBe(false);
    expect(isShownPart(cell("Setup: tables", "sql"))).toBe(false);
    expect(isShownPart(cell("Imports"))).toBe(false);
  });

  it("keeps the work that finds something, and anything that is not code", () => {
    expect(isShownPart(cell("Growth against the S&P 500", "python"))).toBe(
      true
    );
    expect(isShownPart(cell("Who holds it", "sql"))).toBe(true);
    expect(isShownPart(cell("Setup of the trade", "markdown"))).toBe(true);
  });

  it("keeps what is said and what went wrong, but not the thinking", () => {
    expect(isShownPart({ type: "text", text: "It fell 20%." })).toBe(true);
    expect(isShownPart({ type: "error", message: "Stopped" })).toBe(true);
    expect(isShownPart({ type: "thinking", text: "Let me see." })).toBe(false);
  });
});
