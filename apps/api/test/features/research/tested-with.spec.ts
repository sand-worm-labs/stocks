import { describeAsked } from "@/features/research/tested-with";

const rowOf = (rows: ReturnType<typeof describeAsked>, label: string) =>
  rows.find(row => row.label === label);

describe("what a test says it was given", () => {
  it("never says a person chose what they didn't", () => {
    const rows = describeAsked([]);
    expect(rows.map(({ by }) => by)).toEqual([
      "standard",
      "standard",
      "standard",
    ]);
    expect(rowOf(rows, "Loss limit")?.value).toMatch(/^None set/);
  });

  it("says which they chose", () => {
    const rows = describeAsked([{ type: "portfolio-stop", limit: 0.15 }], {
      periodDays: 90,
    });
    expect(rowOf(rows, "Period")).toMatchObject({
      value: "90 days",
      by: "you",
    });
    expect(rowOf(rows, "Loss limit")).toMatchObject({ by: "you" });
    expect(rowOf(rows, "Loss limit")?.value).toContain("15%");
  });
});

describe("the settings of a run made elsewhere", () => {
  it("lists the ones the person chose, beyond the period", () => {
    const rows = describeAsked([], {
      endDate: "2025-06-30",
      rebalanceDays: 5,
      slippage: 0.005,
    });
    expect(rowOf(rows, "Period")).toMatchObject({
      value: "3 years up to 2025-06-30",
      by: "you",
    });
    expect(rowOf(rows, "Rebalanced")).toMatchObject({
      value: "Every 5 trading days",
      by: "you",
    });
    expect(rowOf(rows, "Trading cost")).toMatchObject({
      value: "0.8% of each trade",
      by: "you",
    });
  });
});
