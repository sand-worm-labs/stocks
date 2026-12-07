import { describe, expect, it } from "vitest";

import { SWAP_FEE_RATE } from "@/constants/trade";
import { buildCostLines, reviewOrders } from "@/lib/money/review";
import type { WalletTradePlan } from "@/lib/strategies/client";

const planned = [
  { symbol: "AAPL", spend: 60, receive: 0.3, impact: 0.001 },
  { symbol: "MSFT", spend: 40, receive: 0.1, impact: 0.002 },
];

describe("the orders a purchase shows", () => {
  it("scales the research's plan to the amount typed, and keeps the least it accepts under what it gets", () => {
    const orders = reviewOrders({
      quote: undefined,
      planned,
      scale: 0.5,
      slippage: 0.01,
    });

    expect(orders.map(({ symbol, spend }) => [symbol, spend])).toEqual([
      ["AAPL", 30],
      ["MSFT", 20],
    ]);
    expect(orders[0]?.receive).toBeCloseTo(0.15);
    expect(orders[0]?.minimum).toBeCloseTo(0.15 * 0.99);
  });

  it("takes the pools' quote as it is once there is one", () => {
    const quote = {
      legs: [
        { symbol: "AAPL", usdc: 50, units: 0.25, minimum: 0.24, impact: 0.003 },
      ],
    } as WalletTradePlan;

    expect(reviewOrders({ quote, planned, scale: 1, slippage: 0.01 })).toEqual([
      {
        symbol: "AAPL",
        spend: 50,
        receive: 0.25,
        minimum: 0.24,
        impact: 0.003,
      },
    ]);
  });
});

describe("what a purchase costs besides the stocks", () => {
  it("shows an example's swap fee on top of what is spent", () => {
    const lines = buildCostLines({
      isExample: true,
      spend: 100,
      total: 100 * (1 + SWAP_FEE_RATE),
    });

    expect(lines.map(({ label }) => label)[1]).toContain("Swap fees");
    expect(lines[2]?.value).toBe("none for an example");
  });

  it("says the pools' fee is inside the price for a real purchase", () => {
    const lines = buildCostLines({ isExample: false, spend: 100, total: 100 });

    expect(lines[1]).toEqual({
      label: "Pool fee (0.05%)",
      value: "inside the price",
    });
  });
});
