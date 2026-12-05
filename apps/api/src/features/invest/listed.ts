import { z } from "zod";

import { ruleSchema } from "@/features/strategies/rules/spec";
import type {
  IndexedBasket,
  IndexedVault,
} from "@/infrastructure/indexer/indexer.types";

import type { MadeDetails } from "./make-through-maker";

// The contract's numbers for the weightings (BasketWeighting in apps/contracts)
const EQUAL = 0;
const CUSTOM = 4;

const detailsSchema: z.ZodType<MadeDetails> = z.object({
  ref: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  symbol: z.string().max(20).optional(),
  stocks: z.array(z.string().min(1).max(16)).min(1).max(10),
  rules: z.array(ruleSchema).max(50),
});

export type ListedVault = IndexedVault & { made: MadeDetails };

// Anyone can call the vault maker with anything as its details, so one that doesn't read as the app's own is not listed
export function listedVaults(vaults: IndexedVault[]): ListedVault[] {
  return vaults.flatMap(vault => {
    let written: unknown;
    try {
      written = JSON.parse(vault.details);
    } catch {
      return [];
    }
    const details = detailsSchema.safeParse(written);
    if (!details.success) return [];
    // What it holds is what the contract says, so the names must be one for each
    if (details.data.stocks.length !== vault.stocks.length) return [];
    return [{ ...vault, made: details.data }];
  });
}

// Each stock of a basket with its share of it. A basket weighted by liquidity works its shares out in each round, so none are said.
export function basketStocks(
  basket: IndexedBasket,
  symbols: Map<string, string>
) {
  const weights = basket.weights.map(Number);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return basket.stocks.map((token, position) => {
    // A token the market doesn't list is said by its address, never left out
    const symbol = symbols.get(token) ?? token;
    if (basket.weighting === EQUAL)
      return { symbol, share: 1 / basket.stocks.length };
    if (basket.weighting === CUSTOM && total)
      return { symbol, share: (weights[position] ?? 0) / total };
    return { symbol };
  });
}
