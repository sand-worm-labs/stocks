import type { Address } from "viem";

// What the faucet pays for one request: 0.0001 ETH
export const CLAIM_WEI = 100_000_000_000_000n;

export type Chain = { balanceOf(address: Address): Promise<bigint> };

// "slow-down" is the faucet asking us to wait; any other refusal is thrown
export type Faucet = {
  claim(address: Address): Promise<"sent" | "slow-down">;
};

export type TopUpPace = {
  // Between two claims, so the faucet isn't asked in a burst
  pauseMs: number;
  // After being told to slow down
  waitMs: number;
  // Consecutive slow-downs (about ten minutes at the defaults) before this wallet is left until the next look
  giveUpAfter: number;
};

export const DEFAULT_PACE: TopUpPace = {
  pauseMs: 1000,
  waitMs: 15_000,
  giveUpAfter: 40,
};

export type TopUp =
  | { kind: "enough"; balance: bigint }
  | { kind: "topped-up"; sent: number; wanted: number };

export function claimsNeeded(balance: bigint, min: bigint): number {
  if (balance >= min) return 0;
  const missing = min - balance;
  return Number((missing + CLAIM_WEI - 1n) / CLAIM_WEI);
}

/// Sends a wallet claims until it should hold `min` again. It counts what the wallet is missing once and claims that many times, rather than
/// reading the balance after each, because a claim lands a few seconds after the faucet answers and the balance would lag behind.
export async function topUp(
  chain: Chain,
  faucet: Faucet,
  address: Address,
  min: bigint,
  pace: TopUpPace,
  sleep: (milliseconds: number) => Promise<void>
): Promise<TopUp> {
  const balance = await chain.balanceOf(address);
  const wanted = claimsNeeded(balance, min);
  if (wanted === 0) return { kind: "enough", balance };

  let sent = 0;
  let slowedDown = 0;
  while (sent < wanted && slowedDown < pace.giveUpAfter) {
    const outcome = await faucet.claim(address);
    if (outcome === "slow-down") {
      slowedDown++;
      await sleep(pace.waitMs);
      continue;
    }
    sent++;
    slowedDown = 0;
    await sleep(pace.pauseMs);
  }
  return { kind: "topped-up", sent, wanted };
}
