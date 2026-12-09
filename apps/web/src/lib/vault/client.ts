import { call } from "@/lib/strategies/client";

type Hex = `0x${string}`;

// One transaction for the person's wallet to send, as the API plans it
export type VaultCall = { label: string; to?: Hex; data: Hex };
export type VaultPlan = { chainId: number; calls: VaultCall[] };

type Offer = { kind: string; address: string; strategyId?: string };

// The private vault made for this strategy, if there is one yet
export async function findStrategyVault(strategyId: string) {
  const offers = await call<Offer[]>("/api/invest", "GET");
  const vault = offers.find(
    offer => offer.kind === "vault" && offer.strategyId === strategyId
  );
  return vault?.address;
}

export const planVault = (strategyId: string, wallet: string) =>
  call<VaultPlan>("/api/invest/vaults/plan", "POST", { strategyId, wallet });

// Records the vault the wallet just made, from the transaction that made it
export const recordVault = (strategyId: string, wallet: string, hash: Hex) =>
  call<{ address: string }>("/api/invest/vaults", "POST", {
    strategyId,
    wallet,
    hash,
  });

export const planDeposit = (vault: string, wallet: string, amount: number) =>
  call<VaultPlan>(`/api/invest/${encodeURIComponent(vault)}/plan`, "POST", {
    action: "invest",
    wallet,
    amount,
  });

// The owner's OK for the vault to spend this much on buying, for a strategy that asks before it buys
export const planAllowBuying = (
  vault: string,
  wallet: string,
  amount: number
) =>
  call<VaultPlan>(`/api/invest/${encodeURIComponent(vault)}/plan`, "POST", {
    action: "approve",
    wallet,
    amount,
  });
