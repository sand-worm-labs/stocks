import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatReport,
  reportAsJson,
  estimateTradesLeft,
  type Snapshot,
} from "../../../src/features/market/report.js";

const ETH = 10n ** 18n;

function snapshot(changes: Partial<Snapshot> = {}): Snapshot {
  return {
    at: new Date("2026-11-28T12:00:00Z"),
    uptimeSeconds: 3 * 3600 + 20 * 60,
    pools: 435,
    apart: 2,
    rounds: 1200,
    drifted: 80,
    trades: 250,
    balanceAtStart: 10n * ETH,
    balanceNow: 9n * ETH,
    ...changes,
  };
}

describe("tradesLeft", () => {
  it("says how many more trades the ETH left pays for, at what the trades so far have cost", () => {
    expect(estimateTradesLeft(snapshot())).toBe(2250);
  });

  it("has nothing to say before a trade has been made, or when nothing has been spent", () => {
    expect(estimateTradesLeft(snapshot({ trades: 0 }))).toBeUndefined();
    expect(
      estimateTradesLeft(snapshot({ balanceNow: 10n * ETH }))
    ).toBeUndefined();
  });
});

describe("formatDuration", () => {
  it("says days, hours or minutes, whichever is the biggest that fits", () => {
    expect(formatDuration(5 * 60)).toBe("5m");
    expect(formatDuration(3 * 3600 + 20 * 60)).toBe("3h 20m");
    expect(formatDuration(2 * 86_400 + 5 * 3600)).toBe("2d 5h");
  });
});

describe("formatReport", () => {
  it("puts what matters on one line", () => {
    const line = formatReport(snapshot());
    expect(line).toContain("up 3h 20m");
    expect(line).toContain("435 pools, 2 off their price");
    expect(line).toContain("80 pools traded back in 250 trades");
    expect(line).toContain("9.000000 ETH left (1.000000 spent)");
    expect(line).toContain("enough for about 2,250 more trades");
  });

  it("leaves the runway out before there is one to work out", () => {
    expect(formatReport(snapshot({ trades: 0 }))).not.toContain("enough for");
  });
});

describe("reportAsJson", () => {
  it("is the same facts for a file, with nothing where there is no runway yet", () => {
    const parsed = JSON.parse(reportAsJson(snapshot({ trades: 0 })));
    expect(parsed).toMatchObject({
      at: "2026-11-28T12:00:00.000Z",
      pools: 435,
      apart: 2,
      trades: 0,
      balanceEth: "9.000000",
      tradesLeft: null,
    });
  });
});
