import { describe, expect, it } from "vitest";

import {
  canGoTo,
  describeBacktest,
  describeChanges,
} from "@/lib/versions/describe";

describe("what a version card says", () => {
  it("says what changed from the version before in one line", () => {
    const changes = {
      added: ["AMDc"],
      removed: ["MRVLc"],
      rules: ["Budget 500 USDC → Budget 900 USDC"],
    };
    expect(describeChanges({ changes })).toBe(
      "added AMDc · removed MRVLc · Budget 500 USDC → Budget 900 USDC"
    );
  });

  it("says nothing of changes for the first version", () => {
    expect(describeChanges({})).toBeUndefined();
  });

  it("names where its backtest got to", () => {
    expect(describeBacktest("ready")).toBe("Backtested");
    expect(describeBacktest("failed")).toBe("Backtest didn't finish");
  });
});

describe("going back to a version", () => {
  it("is offered for an earlier version with results while it hasn't traded", () => {
    expect(canGoTo({ isCurrent: false, backtest: "ready" }, false)).toBe(true);
  });

  it("is not offered for the current one, once it trades, or to one that never finished", () => {
    expect(canGoTo({ isCurrent: true, backtest: "ready" }, false)).toBe(false);
    expect(canGoTo({ isCurrent: false, backtest: "ready" }, true)).toBe(false);
    expect(canGoTo({ isCurrent: false, backtest: "failed" }, false)).toBe(
      false
    );
  });
});
