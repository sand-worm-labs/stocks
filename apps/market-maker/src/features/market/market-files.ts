import { readFile, writeFile } from "node:fs/promises"
import type { Address } from "viem"
import { z } from "zod"
import { addressSchema } from "../../common/address.js"

// ------------------------------------------------------------------------------------------------------------------------ the pools made
const marketSchema = z.record(z.object({ stock: addressSchema, pool: addressSchema }))

// A stock with a pool in our market
export type Market = { symbol: string; stock: Address; pool: Address }

// What `pnpm market-create` made, which the keeper and the check read. No file means no pools yet.
export async function readMarkets(file: string): Promise<Market[]> {
  try {
    const recorded = marketSchema.parse(JSON.parse(await readFile(file, "utf8")))
    return Object.entries(recorded).map(([symbol, { stock, pool }]) => ({ symbol, stock, pool }))
  } catch {
    return []
  }
}

export async function writeMarkets(file: string, markets: Market[]): Promise<void> {
  const recorded = Object.fromEntries(markets.map(({ symbol, stock, pool }) => [symbol, { stock, pool }]))
  await writeFile(file, JSON.stringify(recorded, null, 2) + "\n")
}

// ------------------------------------------------------------------------------------------------------------------------ the prices moved on purpose
// { "NVDAc": 0.9 } makes NVDAc's pool aim for 90% of its price, until the line is taken out. It is how a test drops a price on purpose.
const overridesSchema = z.record(z.number().positive())

type Overrides = Record<string, number>

// Read again every round, so a line added while the keeper runs takes effect at once. No file, or one that does not parse, means no overrides.
export async function readOverrides(file: string): Promise<Overrides> {
  try {
    return overridesSchema.parse(JSON.parse(await readFile(file, "utf8")))
  } catch {
    return {}
  }
}

export function withOverride(priceUsd: number, symbol: string, overrides: Overrides): number {
  return priceUsd * (overrides[symbol] ?? 1)
}
