"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useWallet } from "@/components/scaffold-eth/WalletContext";
import { ApiError } from "@/lib/strategies/client";
import {
  findStrategyVault,
  planAllowBuying,
  planDeposit,
  planVault,
  recordVault,
  type VaultPlan,
} from "@/lib/vault/client";
import { testnetClient } from "@/services/web3/testnet-client";
import { announceUsdcChanged } from "@/utils/scaffold-eth/usdc-changed";

// Blocks to wait past each transaction, so the node the API asks next has seen it
const CONFIRMATIONS = 2;

// Puts cash in the strategy's vault for a buy its rules allow only later: the wallet makes the vault the first time, then puts the USDC
// in. The vault buys each stock as soon as its rule allows. `step` says where it has got to, and is empty when nothing is going on.
export function useVaultBuy(strategyId: string) {
  const router = useRouter();
  const { address, send } = useWallet("now");
  const [step, setStep] = useState<string>();

  // Sends each transaction of a plan in turn, and answers with the hash of the last
  const sendPlan = async ({ chainId, calls }: VaultPlan) => {
    let last: `0x${string}` | undefined;
    for (const [index, { label, to, data }] of calls.entries()) {
      const count =
        calls.length > 1 ? ` (${index + 1} of ${calls.length})` : "";
      setStep(`${label}: confirm in your wallet${count}`);
      const hash = await send({ chainId, to, data });
      setStep("Waiting for the network…");
      const receipt = await testnetClient.waitForTransactionReceipt({
        hash,
        confirmations: CONFIRMATIONS,
      });
      if (receipt.status !== "success")
        throw new Error("The network turned it down. Nothing moved; try again");
      last = hash;
    }
    return last;
  };

  const findOrMakeVault = async (wallet: string) => {
    setStep("Finding the strategy's vault…");
    const found = await findStrategyVault(strategyId);
    if (found) return found;

    const plan = await planVault(strategyId, wallet);
    const hash = await sendPlan(plan);
    if (!hash) throw new Error("The vault couldn't be made. Try again");
    setStep("Recording the vault…");
    const { address: vault } = await recordVault(strategyId, wallet, hash);
    return vault;
  };

  // A vault whose rules don't ask before buying has nothing to allow, and says so: that is no reason to stop
  const allowBuying = async (vault: string, wallet: string, amount: number) => {
    try {
      const plan = await planAllowBuying(vault, wallet, amount);
      await sendPlan(plan);
    } catch (error) {
      const isNotAsking = error instanceof ApiError && error.status === 422;
      if (!isNotAsking) throw error;
    }
  };

  // Throws with a message fit to show
  const putIn = async (amount: number) => {
    if (!address) throw new Error("Sign in first");
    try {
      const vault = await findOrMakeVault(address);
      setStep("Getting the deposit ready…");
      const deposit = await planDeposit(vault, address, amount);
      await sendPlan(deposit);
      await allowBuying(vault, address, amount);
      announceUsdcChanged();
      router.refresh();
      return vault;
    } finally {
      setStep(undefined);
    }
  };

  return { putIn, step, isBusy: step !== undefined, address };
}
