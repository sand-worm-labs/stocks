import { execFileSync } from "node:child_process";

import { momentum, trend, volatility } from "@/features/playbook/measures";
import { canRank, findShares, hasMethod } from "@/features/playbook/shares";
import { METHOD_SHARES } from "@/features/research/sandworm/method-cells";
import type { RuleSpec } from "@/features/strategies/rules/spec";

// A price history that drifts by `rate` a day and swings by `swing`, the same every time
function series(rate: number, swing: number, days = 300) {
  return Array.from(
    { length: days },
    (_, day) =>
      100 * (1 + rate) ** day * (1 + swing * Math.sin(day * 2.3 + rate * 1000))
  );
}

const closes = {
  NVDAc: series(0.003, 0.03),
  AMDc: series(0.001, 0.005),
  TSLAc: series(-0.001, 0.06),
  AAPLc: series(0.0005, 0.01),
  // Too young to be ranked by a year, or a trend
  NEWc: series(0.01, 0.02, 70),
};
const symbols = Object.keys(closes);

// What each company had filed: AMD the most profitable, TSLA the cheapest, AAPL's too old, NEWc's filed only today
const TODAY = "2026-06-30";
const filing = (
  quality: number,
  earnings: number,
  filed = "2026-05-01",
  end = "2026-03-31"
) => ({
  filed,
  end,
  quality,
  earnings,
  shares: 1,
  salesGrowth: quality - 0.3,
  earningsGrowth: quality,
  owed: 1 - quality,
});
const accounts = {
  NVDAc: [filing(0.5, 3)],
  AMDc: [filing(0.2, 1, "2026-02-01", "2025-12-31"), filing(0.9, 2)],
  TSLAc: [filing(0.1, 9)],
  AAPLc: [filing(0.99, 50, "2025-05-01", "2025-03-31")],
  NEWc: [filing(0.99, 90, TODAY)],
};
const onFile = { closes, accounts, day: TODAY };

const split: RuleSpec = { type: "split", by: "volatility" };
const pick = (
  by: "momentum" | "trend" | "volatility" | "quality" | "value" | "score",
  count: number
): RuleSpec => ({ type: "pick-top", by, count });
const byScore = (
  count: number,
  weights: { price?: number; business?: number; value?: number } = {}
): RuleSpec => ({ type: "pick-top", by: "score", count, weights });
const cap = (limit: number): RuleSpec => ({ type: "max-weight", limit });

const sharesOf = (rules: RuleSpec[], of = symbols) =>
  Object.fromEntries(findShares(of, rules, { closes }));

describe("what a stock's past prices say", () => {
  it("leaves the latest month out of the 12-month return", () => {
    const flat = Array.from({ length: 232 }, () => 100);
    // A leap inside the last 21 days doesn't count
    const lately = [...flat, ...Array.from({ length: 21 }, () => 200)];
    expect(momentum(lately)).toBe(0);
  });

  it("says nothing when there isn't enough history", () => {
    expect(momentum(closes.NEWc)).toBeUndefined();
    expect(trend(closes.NEWc)).toBeUndefined();
    expect(volatility(closes.NEWc)).toBeGreaterThan(0);
    expect(volatility([100, 101])).toBeUndefined();
  });
});

describe("how much goes in each stock", () => {
  it("is equal parts, and never past the cap, with no split or ranking", () => {
    expect(sharesOf([], ["NVDAc", "AMDc"])).toEqual({ NVDAc: 0.5, AMDc: 0.5 });
    expect(sharesOf([cap(0.3)], ["NVDAc", "AMDc"])).toEqual({
      NVDAc: 0.3,
      AMDc: 0.3,
    });
    expect(hasMethod([cap(0.3)])).toBe(false);
  });

  it("puts less in what swings more", () => {
    const shares = findShares(["NVDAc", "AMDc", "TSLAc"], [split], { closes });
    expect(shares.get("AMDc")!).toBeGreaterThan(shares.get("NVDAc")!);
    expect(shares.get("NVDAc")!).toBeGreaterThan(shares.get("TSLAc")!);
    const whole = [...shares.values()].reduce((sum, share) => sum + share, 0);
    expect(whole).toBeCloseTo(1);
  });

  it("holds only the best by the ranking, leaving out a stock too young to rank", () => {
    expect([
      ...findShares(symbols, [pick("momentum", 2)], { closes }).keys(),
    ]).toEqual(["NVDAc", "AMDc"]);
    expect([
      ...findShares(symbols, [pick("volatility", 1)], { closes }).keys(),
    ]).toEqual(["AMDc"]);
  });

  it("holds them all when too few can be ranked", () => {
    const shares = findShares(["NVDAc", "NEWc"], [pick("momentum", 2)], {
      closes,
    });
    expect([...shares.keys()]).toEqual(["NVDAc", "NEWc"]);
  });

  it("splits equally when a stock's swings aren't known", () => {
    expect(
      Object.fromEntries(findShares(["NVDAc", "GONEc"], [split], { closes }))
    ).toEqual({ NVDAc: 0.5, GONEc: 0.5 });
  });
});

describe("ranking by company accounts", () => {
  const held = (rule: RuleSpec) => [
    ...findShares(symbols, [rule], onFile).keys(),
  ];

  it("takes the most profitable, or the cheapest for what it earns, from what was on file and still current", () => {
    expect(held(pick("quality", 2))).toEqual(["AMDc", "NVDAc"]);
    const prices = symbols.map(symbol => closes[symbol as "NVDAc"].at(-1)!);
    const [nvda, amd, tsla] = [3 / prices[0]!, 2 / prices[1]!, 9 / prices[2]!];
    const cheapest = [
      ["NVDAc", nvda],
      ["AMDc", amd],
      ["TSLAc", tsla],
    ].sort((first, second) => Number(second[1]) - Number(first[1]));
    expect(held(pick("value", 1))).toEqual([cheapest[0]![0]]);
  });

  it("can't be followed with too few accounts to choose by", () => {
    expect(canRank(symbols, [pick("quality", 3)], onFile)).toBe(true);
    expect(canRank(symbols, [pick("quality", 4)], onFile)).toBe(false);
    expect(canRank(symbols, [pick("quality", 1)], { closes })).toBe(false);
    expect(canRank(symbols, [pick("momentum", 4)], { closes })).toBe(true);
  });

  it("ranks by the scorecard only with accounts to read, unless only the price counts", () => {
    expect(canRank(symbols, [byScore(2)], onFile)).toBe(true);
    expect(canRank(symbols, [byScore(2)], { closes })).toBe(false);
    const priceOnly = byScore(2, { business: 0, value: 0 });
    expect(canRank(symbols, [priceOnly], { closes })).toBe(true);
  });
});

const hasPython = (() => {
  try {
    execFileSync("python3", ["-c", "import math"]);
    return true;
  } catch {
    return false;
  }
})();
const describeWithPython = hasPython ? describe : describe.skip;

// The notebook's test works the shares out in python, so it is held to what a purchase would do
describeWithPython("the notebook's shares", () => {
  const cases: RuleSpec[][] = [
    [split],
    [pick("momentum", 2)],
    [pick("trend", 3)],
    [pick("volatility", 2), split],
    [pick("momentum", 2), split, cap(0.4)],
    [cap(0.15)],
    [pick("quality", 2)],
    [pick("value", 2), split],
    [pick("score", 2)],
    [byScore(3, { price: 2, value: 0 })],
    [byScore(1, { business: 0, value: 0 }), split],
  ];

  it("are the ones a purchase uses", () => {
    const base = Object.fromEntries(symbols.map(symbol => [symbol, 0.2]));
    const code = [
      "import json, math",
      METHOD_SHARES,
      `past = json.loads(r'''${JSON.stringify(closes)}''')`,
      `base = json.loads(r'''${JSON.stringify(base)}''')`,
      `cases = json.loads(r'''${JSON.stringify(cases)}''')`,
      `accounts = json.loads(r'''${JSON.stringify(accounts)}''')`,
      `print(json.dumps([method_shares(past, rules, base, accounts, "${TODAY}") for rules in cases]))`,
    ].join("\n");
    const printed = execFileSync("python3", ["-I", "-c", code], {
      encoding: "utf8",
    });
    const tested = JSON.parse(printed) as Record<string, number>[];

    cases.forEach((rules, i) => {
      const bought = findShares(symbols, rules, onFile);
      for (const symbol of symbols)
        expect(tested[i]![symbol]).toBeCloseTo(bought.get(symbol) ?? 0, 10);
    });
  });
});
