import type { Address } from "viem";

import { hasTestPool } from "@/features/market/test-market";

const TOKEN = "0x0000000000000000000000000000000000000001" as Address;
const pool = { usdcReserve: 1n, stockReserve: 1n, feeBps: 30 };

const chainWith = (symbols: string[], hasPool = true) => ({
  tokens: async () => new Map(symbols.map(symbol => [symbol, TOKEN])),
  pool: async () => (hasPool ? pool : undefined),
});

describe("whether the test market sells a stock", () => {
  it("does when the market has the stock and a pool for it", async () => {
    await expect(hasTestPool(chainWith(["ROKc"]), "ROKc")).resolves.toBe(true);
  });

  it("doesn't without the stock, or without a pool", async () => {
    await expect(hasTestPool(chainWith([]), "ROKc")).resolves.toBe(false);
    await expect(hasTestPool(chainWith(["ROKc"], false), "ROKc")).resolves.toBe(
      false
    );
  });
});
