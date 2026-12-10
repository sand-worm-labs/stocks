import { marketSymbol } from "@/features/money/venue-prices";
import { listPricedSymbols } from "@/features/strategies/rules/buy-guards";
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

// The stocks named, with their prices over time
type Market = {
  chain: StockChain;
  stocks: (symbols: string[]) => Promise<Series[]>;
};

// What the worker is told about each contract it trades: where it is, from which block, and what to post to it. The market's prices are
// read only when some contract has a rule that needs them.
export async function keptVaults(kept: Kept[], market: Market) {
  const signalled = kept.filter(({ rules }) => needsSignals(rules));
  const isNeeded = signalled.length > 0;
  const symbols = signalled.flatMap(({ rules, stocks }) =>
    listPricedSymbols(rules, stocks)
  );
  const series = isNeeded ? await market.stocks(symbols) : [];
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
