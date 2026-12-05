import { readAnswers, NOT_SET } from "@/features/strategies/brief/follow-up";
import { parseBrief } from "@/features/strategies/brief/parse";

import { market } from "../../../support/pipeline-fixtures";

const nothingSet = {
  rules: [],
  summary: [
    { label: "Goal", value: NOT_SET },
    { label: "Horizon", value: NOT_SET },
  ],
  strategy: {
    name: "Draft",
    schedule: "monthly" as const,
    root: { type: "group" as const, weighting: "equal" as const, children: [] },
  },
};

describe("a message that is not an answer", () => {
  // Each of these once changed the strategy
  it.each([
    "remove tesla",
    "dont buy tesla",
    "sell my tesla",
    "what is tesla",
    "i hate apple",
  ])("picks no stock from %j", said => {
    expect(readAnswers(said, nothingSet, market)?.include).toBeUndefined();
  });

  it.each([
    "use python to estimate safe periods",
    "is it safe",
    "how do I make money",
    "dont set a budget of 500 dollars",
    "take out the 3 weeks one",
    "ok now take the 20% stop off",
  ])("sets nothing from %j", said => {
    expect(readAnswers(said, nothingSet, market)).toBeUndefined();
  });

  it("takes an age as no horizon", () => {
    const answers = readAnswers("i am 25 years old", nothingSet, market);
    expect(answers?.horizon).toBeUndefined();
  });

  it("takes a number alone as the amount", () => {
    expect(readAnswers("100k", nothingSet, market)?.rules).toEqual([
      { type: "budget", amount: 100_000 },
    ]);
  });
});

describe("the ways people say a number", () => {
  it.each([
    ["put 500 dollar in", 500],
    ["put 100k in", 100_000],
    ["invest 100 thousand dollars", 100_000],
    ["USDC 500 in tech", 500],
  ])("reads the amount in %j", (said, amount) => {
    expect(parseBrief(said).budget?.value).toBe(amount);
  });

  it("reads no amount from a minus one or a pool's size", () => {
    expect(parseBrief("-500 USDC").budget).toBeUndefined();
    expect(parseBrief("only 100K+ liquidity").budget).toBeUndefined();
  });

  it.each([
    "20% max per stock",
    "not more than 20% each",
    "cap each stock at 20%",
    "max 20 percent per stock",
  ])("reads the most in one stock from %j", said => {
    expect(parseBrief(said).maxPerStock?.value).toBe(20);
  });

  it("reads a loss limit, and not a fall that is a reason to buy", () => {
    expect(parseBrief("stop at 15%").loss?.value).toBe(15);
    expect(parseBrief("15% drawdown").loss?.value).toBe(15);
    expect(parseBrief("buy when it drops 15%").loss).toBeUndefined();
  });

  it("takes what is refused as neither goal nor kind", () => {
    expect(parseBrief("no dividends").goal).toBeUndefined();
    expect(parseBrief("for one month").horizon?.value).toBe("Under 1 year");
  });
});
