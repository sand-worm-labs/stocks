import {
  notCarried,
  vaultMoreRules,
  vaultRules,
  vaultStocks,
} from "@/features/invest/vault-terms";
import type { RuleSpec } from "@/features/strategies/rules/spec";

const rules: RuleSpec[] = [
  { type: "budget", amount: 5_000 },
  { type: "max-weight", limit: 0.5 },
  { type: "stop-loss", limit: 0.15 },
  { type: "portfolio-stop", limit: 0.2, pause: 5 },
  { type: "approval" },
];

describe("what a strategy becomes in a vault", () => {
  it("carries the rules the contract can hold, with the budget capped", () => {
    expect(vaultRules(rules, 2)).toMatchObject({
      budget: 1_000_000_000n,
      maxWeightBps: 5_000,
      stopLossBps: 1_500,
      takeProfitBps: 0,
      portfolioStopBps: 2_000,
      pauseSeconds: 604_800,
      approvalRequired: true,
    });
    expect(notCarried(rules, ["NVDAc"])).toEqual([]);
  });

  it("refuses a cap that would stop every buy", () => {
    expect(() => vaultRules(rules, 1)).toThrow("under an equal part");
  });

  it("takes the stocks it would buy, at most six", () => {
    const order = (symbol: string) => ({
      symbol,
      spend: 10,
      receive: 1,
      impact: 0,
    });
    const drafted = (symbols: string[]) => ({
      status: "draft" as const,
      budget: 100,
      orders: symbols.map(order),
    });
    expect(vaultStocks(drafted(["NVDAc", "AMDc"]))).toEqual(["NVDAc", "AMDc"]);
    expect(() => vaultStocks(drafted([]))).toThrow("no stocks yet");
    expect(() => vaultStocks(drafted("abcdefg".split("")))).toThrow(
      "at most 6"
    );
  });
});
