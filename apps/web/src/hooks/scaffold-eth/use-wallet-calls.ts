"use client";

import { useState } from "react";

import { useWallet } from "@/components/scaffold-eth/WalletContext";
import { testnetClient } from "@/services/web3/testnet-client";
import type { WalletPlan } from "@/types/invest";
import { announceUsdcChanged } from "@/utils/scaffold-eth/usdc-changed";

// Blocks to wait past a transaction another one follows, so the node the wallet asks next has seen it
const CONFIRMATIONS_BEFORE_NEXT = 2;

// Sends a plan's transactions from the person's wallet, one at a time. `step` says where it has got to, and is empty when idle.
export function useWalletCalls() {
  const { address, send } = useWallet("now");
  const [step, setStep] = useState<string>();

  // Plans with the connected wallet, sends what the plan says, and then does `after` with the last transaction's hash
  const run = async (
    plan: (wallet: string) => Promise<WalletPlan>,
    after?: (hash: string, wallet: string) => Promise<unknown>
  ) => {
    if (!address) throw new Error("Connect your wallet first");
    try {
      setStep("Getting it ready…");
      const { chainId, calls } = await plan(address);
      let last = "";
      for (const [index, { label, to, data }] of calls.entries()) {
        const count =
          calls.length > 1 ? ` (${index + 1} of ${calls.length})` : "";
        setStep(`${label}: confirm in your wallet${count}`);
        const hash = await send({ chainId, to, data });
        setStep("Waiting for the network…");
        const receipt = await testnetClient.waitForTransactionReceipt({
          hash,
          confirmations:
            index < calls.length - 1 ? CONFIRMATIONS_BEFORE_NEXT : 1,
        });
        if (receipt.status !== "success")
          throw new Error("The network turned it down. Try again");
        last = hash;
      }
      if (after) {
        setStep("Recording it…");
        await after(last, address);
      }
      announceUsdcChanged();
    } finally {
      setStep(undefined);
    }
  };

  return { run, step, isSending: step !== undefined, address };
}
