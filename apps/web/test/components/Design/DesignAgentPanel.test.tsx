import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";

import { DesignAgentPanel } from "@/components/Design/DesignAgentPanel";
import { applyDesignStep, initialDesign } from "@/lib/design/state";
import type { DesignStep } from "@/types/design";

const STEPS: DesignStep[] = [
  { type: "name", name: "Food and oil" },
  { type: "search", query: "oil", found: 0 },
];

function show(...steps: DesignStep[]) {
  const design = steps.reduce(applyDesignStep, initialDesign);
  render(
    <DesignAgentPanel
      brief="food and oil"
      design={design}
      onRetry={() => {}}
      onStop={() => {}}
    />
  );
  const card = screen.getByRole("region", { name: "Your agent at work" });
  fireEvent.click(within(card).getByRole("button", { name: /Your agent/ }));
  // The two steps above, so a row for each
  return within(card).getAllByRole("listitem") as [HTMLElement, HTMLElement];
}

describe("the agent beside a design", () => {
  // The test page can't scroll, and the panel keeps its newest step in view
  beforeAll(() => {
    Element.prototype.scrollTo = () => {};
  });

  it("draws its steps as the chat's card, turning only on the newest", () => {
    const [named, searched] = show(...STEPS);

    expect(within(named).getByText("Changed")).toBeTruthy();
    expect(within(named).queryByRole("img", { name: "Working" })).toBeNull();
    expect(within(searched).getByText("Looked")).toBeTruthy();
    expect(within(searched).getByRole("img", { name: "Working" })).toBeTruthy();
  });

  it("stops turning once the design is done", () => {
    show(...STEPS, { type: "done" });

    expect(screen.queryByRole("img", { name: "Working" })).toBeNull();
  });
});

describe("what the agent says as it designs", () => {
  it("is formatted, so blank lines and stars never show", () => {
    const said = "**Naming it**\nChinese Stocks\n\n\n\n\nSearching Base";
    const { container } = render(
      <DesignAgentPanel
        brief="china"
        design={{ ...initialDesign, phase: "designing", said }}
        onRetry={() => {}}
        onStop={() => {}}
      />
    );

    expect(screen.getByText("Naming it").tagName).toBe("STRONG");
    expect(container).not.toHaveTextContent("**");
  });
});
