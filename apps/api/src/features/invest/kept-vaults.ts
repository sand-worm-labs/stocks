import { marketSymbol } from "@/features/money/venue-prices";
import type { Series } from "@/features/strategies/rules/price-series";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { StockChain } from "@/infrastructure/chain/stock-market";

import { needsSignals, vaultSignals } from "./vault-signals";

type Kept = {
  address: string;
  block: number;
  stocks: string[];
  rules: RuleSpec[];
};

type Market = { chain: StockChain; stocks: () => Promise<Series[]> };

// What the worker is told about each contract it trades: where it is, from which block, and what to post to it. The market's prices are
// read only when some contract has a rule that needs them.
export async function keptVaults(kept: Kept[], market: Market) {
  const isNeeded = kept.some(({ rules }) => needsSignals(rules));
  const series = isNeeded ? await market.stocks() : [];
  const tokens = isNeeded ? await market.chain.tokens() : undefined;

  return kept.map(({ address, block, stocks, rules }) => {
    if (!needsSignals(rules)) return { address, block };
    const signals = vaultSignals(rules, stocks, series).flatMap(signal => {
      const token = tokens?.get(marketSymbol(signal.symbol));
      return token ? [{ ...signal, token }] : [];
    });
    return { address, block, signals };
  });
}
