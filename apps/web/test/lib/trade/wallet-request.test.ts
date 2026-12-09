import { describe, expect, it } from "vitest";

import { toWalletRequest } from "@/lib/trade/wallet-request";

describe("toWalletRequest", () => {
  it("asks to buy the amount said, across the stocks named", () => {
    expect(
      toWalletRequest({ action: "buy", amount: 100, symbols: ["NVDAc"] }, 50)
    ).toEqual({
      action: "buy",
      amount: 100,
      symbols: ["NVDAc"],
      slippageBps: 50,
    });
  });

  it("has nothing to ask for a buy with no amount", () => {
    expect(toWalletRequest({ action: "buy" }, 50)).toBeUndefined();
  });

  it("asks to sell a share of what was named, or to close", () => {
    expect(
      toWalletRequest({ action: "sell", symbols: ["AAPLc"], share: 0.5 }, 50)
    ).toEqual({
      action: "sell",
      symbols: ["AAPLc"],
      share: 0.5,
      slippageBps: 50,
    });
    expect(toWalletRequest({ action: "close" }, 50)).toEqual({
      action: "close",
      slippageBps: 50,
    });
  });
});
