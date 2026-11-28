import { describe, expect, it } from "vitest"

import { isReady, readyAt, readyStocks, waitText, type FaucetStock } from "@/lib/faucet/claim-status"

const DAY = 86_400n
const stock = (lastClaim: bigint): FaucetStock => ({
  address: "0x01",
  symbol: "BEc",
  name: "Bloom Energy Corporation",
  balance: 0n,
  lastClaim,
})

describe("claim status", () => {
  it("is ready at once for a stock never claimed", () => {
    expect(readyAt(stock(0n), DAY)).toBe(0n)
    expect(isReady(stock(0n), 1_000n, DAY)).toBe(true)
  })

  it("is ready a cooldown after the last claim, and not before", () => {
    expect(isReady(stock(1_000n), 1_000n + DAY - 1n, DAY)).toBe(false)
    expect(isReady(stock(1_000n), 1_000n + DAY, DAY)).toBe(true)
  })

  it("picks the stocks that are ready", () => {
    const stocks = [stock(0n), stock(1_000n)]
    expect(readyStocks(stocks, 2_000n, DAY)).toEqual([stocks[0]])
  })

  it("says the wait in hours and minutes, rounding up", () => {
    expect(waitText(12_000n)).toBe("3h 20m")
    expect(waitText(61n)).toBe("2m")
    expect(waitText(3_600n)).toBe("1h 0m")
  })
})
