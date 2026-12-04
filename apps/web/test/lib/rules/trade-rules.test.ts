import { describe, expect, it } from "vitest";

import { isExitRule } from "@/lib/rules/readings";
import {
  describeRule,
  explainRule,
  ruleOf,
  type RuleSpec,
  specOf,
} from "@/lib/rules/spec";
import { standingsFrom, withStandings } from "@/lib/rules/standings";

const isAbove100 = {
  left: { symbol: "AAPLc", indicator: { kind: "price" as const } },
  op: ">" as const,
  right: { value: 100 },
};

const RULES: RuleSpec[] = [
  { type: "max-per-buy", amount: 50 },
  { type: "max-invested", amount: 200 },
  { type: "limit-buy", symbol: "AAPLc", price: 90 },
  { type: "buy-dip", fall: 0.1, days: 5 },
  { type: "buy-when", condition: isAbove100 },
  { type: "trailing-stop", limit: 0.15 },
  { type: "limit-sell", symbol: "AAPLc", price: 120 },
  { type: "min-hold", days: 30 },
  { type: "sell-by", date: "2027-03-31" },
  { type: "sell-when", condition: isAbove100 },
  { type: "sell-on-fall", fall: 0.1, days: 15, share: 0.5 },
];

describe("rules about buying and selling", () => {
  it("are kept whole and put in words", () => {
    for (const spec of RULES) {
      expect(specOf(ruleOf(spec, 1))).toEqual(spec);
      expect(describeRule(spec)).not.toMatch(/undefined|NaN|\[object/);
      expect(explainRule(spec).text).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it("are exits when they say when to sell", () => {
    const exits = RULES.filter(spec => isExitRule(ruleOf(spec, 1)));
    expect(exits.map(({ type }) => type)).toEqual([
      "trailing-stop",
      "limit-sell",
      "min-hold",
      "sell-by",
      "sell-when",
      "sell-on-fall",
    ]);
  });

  // The same words as the API's label, so a rule reads one way everywhere
  it("say how much to sell after a fall", () => {
    const all: RuleSpec = { type: "sell-on-fall", fall: 0.15, days: 21 };
    expect(describeRule(all)).toBe(
      "Sell all of a stock that falls 15% in 21 trading days"
    );
    expect(explainRule(all).text).toBe(
      "tell you to sell all of a stock that falls 15% in 21 trading days."
    );
  });

  it("stand as the API says they do", () => {
    const rule = ruleOf({ type: "sell-by", date: "2027-03-31" }, 2);
    const standings = standingsFrom([
      {
        id: 2,
        standing: { reading: "The date has come", isBroken: true },
      },
    ]);

    const [one] = withStandings([{ rule, reading: "" }], standings);

    expect(one).toMatchObject({
      reading: "The date has come",
      broken: true,
      rule: { state: "broken" },
    });
  });
});
