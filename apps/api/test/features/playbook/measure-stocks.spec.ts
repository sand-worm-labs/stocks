import { measureStocks } from "@/features/playbook/measure-stocks";

const series = (rate: number, swing: number) =>
  Array.from(
    { length: 300 },
    (_, day) => 100 * (1 + rate) ** day * (1 + swing * Math.sin(day * 2.3))
  );

const closes: Record<string, number[]> = {
  AAAc: series(0.001, 0.03),
  // The same swings on the same days
  BBBc: series(0.0012, 0.03),
  NEWc: [],
};
const read = {
  closes: async (symbol: string) => closes[symbol] ?? [],
  accounts: async () => [],
};

describe("how stocks have behaved", () => {
  it("gives each one's numbers, and says when they move as one", async () => {
    const { stocks, together } = await measureStocks(["AAAc", "BBBc"], read);

    expect(stocks[0]!.momentum).toBeGreaterThan(0);
    expect(stocks[0]!.worstFall).toBeLessThan(0);
    expect(together!.average).toBeGreaterThan(0.9);
    expect(together!.warning).toContain("closer to one bet");
  });

  it("says nothing it can't work out", async () => {
    const { stocks, together } = await measureStocks(["NEWc"], read);
    expect(stocks[0]).toEqual({ symbol: "NEWc" });
    expect(together).toBeUndefined();
  });
});
