import type { Hex } from "viem";
import { z } from "zod";

import { listSymbols } from "@/features/strategies/language/evaluate";
import {
  StrategyError,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import { toLedgerLines } from "@/features/money/wallet-lines";
import { marketSymbol } from "@/features/money/venue-prices";
import type { StockChain } from "@/infrastructure/chain/stock-market";
import { toTradeRef } from "./plan";

export const confirmSchema = z.object({
  hash: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
  // The sale was made to close the strategy
  isClosing: z.boolean().optional(),
});

type Confirmation = z.infer<typeof confirmSchema>;

// Records a trade the person's wallet made, from what the chain says happened, never from what the browser says. Asking twice records it once.
export async function confirmTrade(
  service: StrategyService,
  chain: StockChain,
  ownerId: string,
  id: string,
  { hash, isClosing }: Confirmation
) {
  const record = await service.getOwned(ownerId, id);
  const isKnown = record.ledger?.some(
    ({ txHash }) => txHash?.toLowerCase() === hash.toLowerCase()
  );
  if (isKnown) return { status: record.status };

  const trade = await chain.trade(hash as Hex).catch(() => {
    throw new StrategyError(
      "We couldn't read that transaction yet. Try again in a moment",
      503
    );
  });
  if (!trade)
    throw new StrategyError(
      "That transaction failed on the chain, so nothing was traded",
      422
    );

  const own = trade.swaps.filter(({ ref }) => ref === toTradeRef(id));
  if (!own.length)
    throw new StrategyError(
      "That transaction has no trade for this strategy",
      422
    );

  const tokens = await chain.tokens();
  const symbolOf = new Map(
    [...tokens].map(([symbol, token]) => [token.toLowerCase(), symbol])
  );
  // All its stocks too: a ranking can bring in one that was never ordered or held
  const names = [
    ...[...(record.orders ?? []), ...(record.ledger ?? [])].flatMap(
      ({ symbol }) => (symbol ? [symbol] : [])
    ),
    ...listSymbols(record.strategy.root),
  ];
  const swaps = own.map(swap => {
    const listed = symbolOf.get(swap.token.toLowerCase());
    // The strategy's own spelling of the symbol, which the market's can differ from by its punctuation
    const symbol = names.find(name => marketSymbol(name) === listed);
    if (!symbol)
      throw new StrategyError(
        "That transaction trades a stock this strategy doesn't have",
        422
      );
    return { ...swap, symbol };
  });

  const saved = await service.recordTrade(ownerId, id, {
    lines: toLedgerLines(swaps, trade.at.toISOString(), hash.toLowerCase()),
    isClosing,
  });
  return { status: saved.status };
}
