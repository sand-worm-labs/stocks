import { parseUnits } from "viem";

import { checkPrices, quoteSale } from "@/features/money/price-checks";
import type { Pool } from "@/infrastructure/chain/stock-market";

// A pool of `depth` USDC a side at `price`
const pool = (price: number, depth = 1_000_000): Pool => ({
  usdcReserve: parseUnits(String(depth), 6),
  stockReserve: parseUnits((depth / price).toFixed(8), 8),
  feeBps: 5,
});
const held = [{ symbol: "SNDKc", units: 0.29286165 }];
const problems = (
  pools: Record<string, Pool>,
  market: Record<string, number>
) => checkPrices(held, pools, market).map(({ problem }) => problem);

describe("checking the prices a person is shown", () => {
  it("says nothing when the pool agrees with the real market and a sale brings what is shown", () => {
    expect(problems({ SNDKc: pool(707) }, { SNDKc: 708 })).toEqual([]);
  });

  it("says so when the test price is far from the real one, with both numbers", () => {
    const [check] = checkPrices(
      held,
      { SNDKc: pool(85.33) },
      { SNDKc: 707.23 }
    );
    expect(check).toMatchObject({ problem: "off-market" });
    expect(check!.message).toContain(
      "85.33 USDC on the test market, 87.9% below the real 707.23"
    );
  });

  it("says a price is missing, or that there is nothing to check it against, and never passes over either", () => {
    expect(problems({}, { SNDKc: 707 })).toEqual(["unavailable"]);
    expect(problems({ SNDKc: pool(707) }, {})).toEqual(["unchecked"]);
  });

  it("says when selling would bring clearly less than the value shown", () => {
    const small = pool(100, 500);
    expect(quoteSale(small, 1)).toBeLessThan(85);
    expect(
      checkPrices([{ symbol: "A", units: 1 }], { A: small }, { A: 100 }).map(
        ({ problem }) => problem
      )
    ).toEqual(["thin"]);
  });
});
