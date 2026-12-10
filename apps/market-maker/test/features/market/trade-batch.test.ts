import { parseEther } from "viem";
import { describe, expect, it, vi } from "vitest";

import type { Trading } from "../../../src/features/market/keeper-types.js";
import { tradeBatch } from "../../../src/features/market/trade-batch.js";

const ADDRESS = "0xA26976aC01cE61041c784a61d20423eF01f0d9B2" as const;
const RESERVE = parseEther("0.003");

describe("tradeBatch", () => {
  it("sends nothing while the wallet is under its gas reserve", async () => {
    const writeContract = vi.fn();
    const pool = { status: "success", result: [10n ** 24n, 10n ** 24n] };
    // Only what is reached before the first transaction
    const trading = {
      config: { feeBps: 5, gasReserve: RESERVE },
      reader: {
        multicall: async () => [pool],
        getBalance: async () => RESERVE - 1n,
      },
      chain: { wallet: { account: { address: ADDRESS }, writeContract } },
    } as unknown as Trading;
    const plan = {
      market: { symbol: "TEST", stock: ADDRESS, pool: ADDRESS },
      isStockToken0: true,
      from: 1,
      toPrice: 1.5,
      legs: [],
    };

    const trades = await tradeBatch(trading, [{ plan, aim: 1.5 }]);

    expect(trades).toBe(0);
    expect(writeContract).not.toHaveBeenCalled();
  });
});
