import { readWeights } from "@/features/scorecard/read-weights";
import { markOf } from "@/features/scorecard/scales";
import { DEFAULT_WEIGHTS, scoreCompany } from "@/features/scorecard/score";
import { ruleSchema } from "@/features/strategies/rules/spec";

describe("a company's marks", () => {
  it("puts a figure on its scale, the calmer and the less owed the better", () => {
    expect(markOf("momentum", 0.5)).toBe(100);
    expect(markOf("momentum", -0.9)).toBe(0);
    expect(markOf("volatility", 0.3)).toBe(100);
    expect(markOf("owed", 0.95)).toBe(0);
  });

  it("averages the figures of each part, and the parts into one mark", () => {
    const card = scoreCompany({
      momentum: 0.5,
      trend: -0.45,
      quality: 0.65,
      earningsYield: -0.15,
    });

    expect(card.parts).toEqual({ price: 50, business: 100, value: 0 });
    expect(card.score).toBe(50);
  });

  it("counts a part as much as was asked", () => {
    const inputs = { momentum: 0.5, quality: 0.05 };
    const doubled = { ...DEFAULT_WEIGHTS, business: 2 };
    const without = { ...DEFAULT_WEIGHTS, business: 0 };

    expect(scoreCompany(inputs, doubled).score).toBeCloseTo(100 / 3);
    expect(scoreCompany(inputs, without).score).toBe(100);
  });

  it("counts buying by those who run it, and never selling against it", () => {
    const bought = scoreCompany({ momentum: -0.45, insiderBuyers: 2 });
    const not = scoreCompany({ momentum: -0.45, insiderBuyers: 0 });

    expect(bought.parts.insiders).toBe(100);
    expect(bought.score).toBe(50);
    expect(not.parts.insiders).toBeUndefined();
    expect(not.score).toBe(0);
  });

  it("leaves the news out until it is switched on", () => {
    const inputs = { momentum: -0.45, news: { good: 2, bad: 0 } };
    const counted = { ...DEFAULT_WEIGHTS, news: 1 };

    expect(scoreCompany(inputs).parts.news).toBe(80);
    expect(scoreCompany(inputs).score).toBe(0);
    expect(scoreCompany(inputs, counted).score).toBe(40);
  });

  it("marks nothing from news and dealings alone, as for a company not yet listed", () => {
    const card = scoreCompany(
      { insiderBuyers: 1, news: { good: 1, bad: 0 } },
      { ...DEFAULT_WEIGHTS, news: 1 }
    );

    expect(card.score).toBeUndefined();
  });

  it("reads the weights asked for, keeping the usual ones for the rest", () => {
    expect(readWeights("price:2, news:1,value:9,nonsense:2")).toEqual({
      ...DEFAULT_WEIGHTS,
      price: 2,
      news: 1,
    });
    expect(readWeights()).toEqual(DEFAULT_WEIGHTS);
  });
});

describe("a ranking by the scorecard", () => {
  it("is refused when nothing counts", () => {
    const rule = { type: "pick-top", by: "score", count: 2 };

    expect(ruleSchema.safeParse(rule).success).toBe(true);
    expect(
      ruleSchema.safeParse({ ...rule, weights: { price: 2 } }).success
    ).toBe(true);
    const nothing = { price: 0, business: 0, value: 0 };
    expect(ruleSchema.safeParse({ ...rule, weights: nothing }).success).toBe(
      false
    );
    expect(
      ruleSchema.safeParse({ ...rule, weights: { news: 1 } }).success
    ).toBe(false);
  });
});
