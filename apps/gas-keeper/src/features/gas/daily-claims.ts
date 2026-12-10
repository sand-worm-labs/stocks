import type { Address } from "viem";

// What the faucet pays for one request: 0.0001 ETH
export const CLAIM_WEI = 100_000_000_000_000n;
// How long a refused wallet waits, so the faucet isn't hammered once the day's claims are used up
export const RETRY_MS = 60_000;

const DAY_MS = 24 * 60 * 60 * 1000;

// "slow-down" is the faucet asking us to wait; any other refusal is thrown
export type Faucet = {
  claim(address: Address): Promise<"sent" | "slow-down">;
};

// How much of the day's ETH one wallet is to be given
export type Share = { wallet: Address; perDay: bigint };

export type Turn = {
  wallet: Address;
  everyMs: number;
  dueAt: number;
  retryAt: number;
};

// A wallet's claims are spread over the day, as the faucet counts them over any 24 hours
export function planTurns(shares: Share[], now: number): Turn[] {
  return shares.map(({ wallet, perDay }) => {
    const claimsPerDay = Number(perDay / CLAIM_WEI);
    const everyMs = DAY_MS / claimsPerDay;
    return { wallet, everyMs, dueAt: now, retryAt: now };
  });
}

const readyAt = ({ dueAt, retryAt }: Turn) => Math.max(dueAt, retryAt);

// The most overdue goes first, which keeps the shares in proportion when the faucet gives fewer than asked
export function pickTurn(turns: Turn[], now: number): Turn | undefined {
  const ready = turns.filter(turn => readyAt(turn) <= now);
  const [mostOverdue] = ready.sort((a, b) => a.dueAt - b.dueAt);
  return mostOverdue;
}

export function msUntilReady(turns: Turn[], now: number): number {
  const soonest = Math.min(...turns.map(readyAt));
  return Math.max(0, soonest - now);
}

/// Claims once for a wallet. A refused claim stays owed, so it is made up as soon as the faucet gives again.
export async function takeTurn(
  turn: Turn,
  faucet: Faucet,
  now: number
): Promise<void> {
  try {
    const outcome = await faucet.claim(turn.wallet);
    if (outcome === "slow-down")
      throw new Error("the faucet said to slow down");
    turn.dueAt += turn.everyMs;
  } catch (error) {
    turn.retryAt = now + RETRY_MS;
    throw error;
  }
}
