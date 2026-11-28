import { readFile, writeFile } from "node:fs/promises"
import type { Address } from "viem"
import { z } from "zod"
import { addressSchema } from "../../common/hex.schema.js"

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
