import { describe, expect, it } from "vitest"
import { readStockPrices } from "../../../src/features/market/prices.js"
import { addressOf } from "../../support/addresses.js"

// An API that answers /market/stocks and /market/quotes
function fakeApi(stocks: unknown[], quotes: Record<string, { price: number }>) {
  const asked: string[] = []
  const send = (async (url: string) => {
    asked.push(url)
    const body = url.includes("/market/quotes") ? quotes : stocks
    return { ok: true, json: async () => body }
  }) as unknown as typeof fetch
  return { send, asked }
}

describe("readStockPrices", () => {
  it("uses the price the web app shows, and a share's price where it shows none", async () => {
    const stocks = [
      { symbol: "NVDAc", name: "NVIDIA Corporation", address: addressOf(1), price: 150, liquidity: 900_000 },
      { symbol: "RKTc", name: "Rocket Companies", address: addressOf(2) },
    ]
    const { send, asked } = fakeApi(stocks, { RKT: { price: 18.5 } })

    const prices = await readStockPrices({ url: "http://api", key: "k" }, send)

    expect(prices.map(({ symbol, priceUsd }) => [symbol, priceUsd])).toEqual([["NVDAc", 150], ["RKTc", 18.5]])
    // Only the stock with no price is looked up, by its share's ticker
    expect(asked.some((url) => url.includes("tickers=RKT"))).toBe(true)
    expect(asked.some((url) => url.includes("NVDA"))).toBe(false)
  })

  it("leaves out a stock with no price from either place, or no token", async () => {
    const stocks = [
      { symbol: "AAAc", address: addressOf(1) },
      { symbol: "BBBc", price: 5 },
    ]
    const { send } = fakeApi(stocks, {})
    expect(await readStockPrices({ url: "http://api", key: "k" }, send)).toEqual([])
  })

  it("names a pool as the real token is named, with no dot", async () => {
    const stocks = [{ symbol: "BRK.Bc", address: addressOf(3), price: 480 }]
    const { send } = fakeApi(stocks, {})
    const [only] = await readStockPrices({ url: "http://api", key: "k" }, send)
    expect(only?.symbol).toBe("BRKBc")
  })
})
