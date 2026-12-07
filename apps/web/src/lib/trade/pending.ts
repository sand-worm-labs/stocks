import { ApiError, confirmWalletTrade } from "@/lib/strategies/client";

// A trade the wallet has sent but the app hasn't written down yet. It is kept in the browser until the API has recorded it, so closing the tab
// or losing the connection in between loses nothing: the money has moved, and it is recorded on the next visit.
export type PendingTrade = { hash: string; isClosing?: boolean };

const keyOf = (strategyId: string) => `sandworm:pending-trade:${strategyId}`;
const ATTEMPTS = 3;
const PAUSE_MS = 3_000;

export function keepPending(strategyId: string, trade: PendingTrade) {
  localStorage.setItem(keyOf(strategyId), JSON.stringify(trade));
}

export function readPending(strategyId: string): PendingTrade | undefined {
  const kept = localStorage.getItem(keyOf(strategyId));
  return kept ? (JSON.parse(kept) as PendingTrade) : undefined;
}

export function forgetPending(strategyId: string) {
  localStorage.removeItem(keyOf(strategyId));
}

// Records it, trying again while the API can't read it yet. One the API refuses for good (it failed, or isn't this strategy's) is forgotten.
export async function recordPending(
  strategyId: string,
  trade: PendingTrade
): Promise<{ status: string }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const recorded = await confirmWalletTrade(strategyId, trade);
      forgetPending(strategyId);
      return recorded;
    } catch (error) {
      const status = error instanceof ApiError ? error.status : undefined;
      if (status === 422) forgetPending(strategyId);
      if (status !== 503 || attempt === ATTEMPTS) throw error;
      await new Promise(resolve => setTimeout(resolve, PAUSE_MS));
    }
  }
}
