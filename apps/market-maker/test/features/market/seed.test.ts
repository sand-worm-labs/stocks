import { describe, expect, it } from "vitest"
import { seedAmounts } from "../../../src/features/market/seed.js"

describe("seedAmounts", () => {
  it("puts half the depth on each side, at the stock's price", () => {
    // $1M deep: $500,000 of USDC (6 decimals) and 500000 / 150 = 3333.33 stocks (8 decimals)
    expect(seedAmounts(1_000_000, 150)).toEqual({ usdc: 500_000_000_000n, stock: 333_333_333_333n })
  })
})
