import { readFile, writeFile } from "node:fs/promises";
import type { Address } from "viem";
import { z } from "zod";
import { addressSchema } from "../../common/address.js";

const marketSchema = z.record(
  z.object({ stock: addressSchema, pool: addressSchema })
);

export type Market = { symbol: string; stock: Address; pool: Address };

export async function readMarkets(file: string): Promise<Market[]> {
  try {
    const recorded = marketSchema.parse(
      JSON.parse(await readFile(file, "utf8"))
    );
    return Object.entries(recorded).map(([symbol, { stock, pool }]) => ({
      symbol,
      stock,
      pool,
    }));
  } catch {
    return [];
  }
}

export async function writeMarkets(
  file: string,
  markets: Market[]
): Promise<void> {
  const recorded = Object.fromEntries(
    markets.map(({ symbol, stock, pool }) => [symbol, { stock, pool }])
  );
  await writeFile(file, JSON.stringify(recorded, null, 2) + "\n");
}

const overridesSchema = z.record(z.number().positive());

type Overrides = Record<string, number>;

export async function readOverrides(file: string): Promise<Overrides> {
  try {
    return overridesSchema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch {
    return {};
  }
}

export function withOverride(
  priceUsd: number,
  symbol: string,
  overrides: Overrides
): number {
  return priceUsd * (overrides[symbol] ?? 1);
}
