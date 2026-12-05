import { buildBuyOrders } from "@/features/strategies/design/buy-orders";
import type { Market } from "@/features/strategies/design/pipeline.types";
import {
  buildPlainBuyDesign,
  readPlainBuy,
} from "@/features/strategies/design/plain-buy";

const stock = (symbol: string, name: string) => ({
  symbol,
  name,
  price: 100,
  liquidity: 1_000_000,
  address: "0x0000000000000000000000000000000000000001",
});
// Only what a purchase reads of a stock is given
const market = {
  stocks: [
    stock("NVDAc", "NVIDIA Corporation"),
    stock("AAPLc", "Apple Inc."),
    stock("TSLAc", "Tesla, Inc."),
  ],
  categories: [],
} as unknown as Market;

describe("readPlainBuy", () => {
  it.each([
    ["buy nvidia", ["NVDAc"], undefined],
    ["I just want to buy Nvidia stock", ["NVDAc"], undefined],
    ["buy $100 of Nvidia", ["NVDAc"], 100],
    ["buy and hold Tesla with 50 USDC", ["TSLAc"], 50],
    ["buy 300$ of Nvidia, Apple and Tesla", ["NVDAc", "AAPLc", "TSLAc"], 300],
  ])("reads %s", (text, symbols, amount) => {
    expect(readPlainBuy(text, market)).toEqual({ symbols, amount });
  });

  it.each([
    "buy nvidia if it drops 10%",
    "buy nvidia and sell apple",
    "buy AI stocks",
    "buy nvidia and some company nobody has heard of",
    "grow my money with nvidia",
    "don't buy nvidia",
  ])("leaves %s to the designer", text => {
    expect(readPlainBuy(text, market)).toBeUndefined();
  });
});

describe("buyOrders", () => {
  it("splits the budget equally", () => {
    const design = buildPlainBuyDesign("buy $100 of Nvidia and Apple", {
      symbols: ["NVDAc", "AAPLc"],
      amount: 100,
    });

    const orders = buildBuyOrders(design, market);

    expect(orders.map(({ symbol, spend }) => [symbol, spend])).toEqual([
      ["NVDAc", 50],
      ["AAPLc", 50],
    ]);
  });
});
