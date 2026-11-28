import { readFile } from "node:fs/promises"
import { z } from "zod"

// { "NVDAc": 0.9 } makes NVDAc's pool aim for 90% of its price, until the line is taken out. It is how a test drops a price on purpose.
const overridesSchema = z.record(z.number().positive())

export type Overrides = Record<string, number>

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
