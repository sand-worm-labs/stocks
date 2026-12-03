"use client";

import { useState } from "react";
import { baseSepolia } from "viem/chains";
import { toast } from "sonner";

import { ACTION } from "@/constants/components/wallet/wallet-check-row";

import { useWallet } from "./WalletContext";

// Asks the connected wallet to move to Base Sepolia, the test network. The wallet shows its own prompt, and the app follows
// the wallet's network once it has moved (see NetworkFollowsWallet).
export function SwitchNetworkButton() {
  const { approve } = useWallet();
  const [isSwitching, setIsSwitching] = useState(false);

  const switchNetwork = async () => {
    setIsSwitching(true);
    try {
      await approve.switchChain(baseSepolia.id);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't switch your wallet's network."
      );
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <button
      type="button"
      className={ACTION}
      onClick={switchNetwork}
      disabled={isSwitching}
    >
      {isSwitching ? "Switching…" : "Switch to Base Sepolia"}
    </button>
  );
}
