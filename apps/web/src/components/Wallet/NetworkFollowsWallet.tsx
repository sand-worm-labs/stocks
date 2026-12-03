"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { base } from "viem/chains";

import { appChainById } from "@/constants/chains";
import {
  readTradingMode,
  type TradingMode,
  writeTradingMode,
} from "@/lib/trading-mode/client";

import { useWallet } from "./WalletContext";

// Which network the app trades on is the one the person's wallet is on: Base is live, Base Sepolia is testnet. A wallet on any other network,
// or none, leaves the choice as it was, which they can change in Settings.
export function NetworkFollowsWallet() {
  const router = useRouter();
  const { network } = useWallet();
  const chain = appChainById(network);

  useEffect(() => {
    if (!chain) return;
    const mode: TradingMode = chain.id === base.id ? "live" : "testnet";
    if (readTradingMode() === mode) return;
    writeTradingMode(mode);
    router.refresh();
  }, [chain, router]);

  return null;
}
