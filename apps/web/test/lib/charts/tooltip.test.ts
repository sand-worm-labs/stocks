import { describe, expect, it } from "vitest";

import { buildTooltip } from "@/lib/charts/tooltip";

const points = [
  { label: "Mon", time: 1, value: 100 },
  { label: "Tue", time: 2, value: 110 },
];
const spy = { name: "SPY", value: 105, color: "#64748b" };
const input = {
  index: 1,
  points,
  view: "value" as const,
  name: "Strategy",
  color: "#7F56D9",
  funds: [spy],
};

describe("what the tooltip says", () => {
  it("says nothing past the end of the line", () => {
    expect(buildTooltip({ ...input, index: 5 })).toBeUndefined();
  });

  it("shows the strategy and each fund in USDC, and how far ahead it is of the first fund", () => {
    const tip = buildTooltip(input);

    expect(tip?.title).toBe("Tue");
    expect(tip?.rows.map(({ label, dashed }) => [label, dashed])).toEqual([
      ["Strategy", undefined],
      ["SPY", true],
    ]);
    expect(tip?.footer).toContain("against SPY");
    expect(tip?.footer).toContain("USDC");
  });

  it("compares in percentage points when the chart shows returns", () => {
    const tip = buildTooltip({ ...input, view: "return" });

    expect(tip?.rows[0]?.value).toBe("+10.0%");
    expect(tip?.rows[1]?.value).toBe("+5.00%");
    expect(tip?.footer).toBe("+5.00 points against SPY");
  });

  it("does not compare in USDC once money has been moved in or out", () => {
    const withDeposit = [points[0]!, { ...points[1]!, flow: 5 }];

    expect(
      buildTooltip({ ...input, points: withDeposit })?.footer
    ).toBeUndefined();
  });

  it("has no comparison with no fund picked", () => {
    expect(buildTooltip({ ...input, funds: [] })?.footer).toBeUndefined();
  });
});
