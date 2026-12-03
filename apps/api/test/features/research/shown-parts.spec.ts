import { isShownPart } from "@/features/research/shown-parts";

describe("what is shown of a research run", () => {
  it("keeps every cell the agent worked on, whatever its title", () => {
    expect(
      isShownPart({ type: "action", state: "ran", title: "Load factor" })
    ).toBe(true);
  });

  it("keeps what is said and what went wrong, but not the thinking", () => {
    expect(isShownPart({ type: "text", text: "It fell 20%." })).toBe(true);
    expect(isShownPart({ type: "error", message: "Stopped" })).toBe(true);
    expect(isShownPart({ type: "thinking", text: "Let me see." })).toBe(false);
  });
});
