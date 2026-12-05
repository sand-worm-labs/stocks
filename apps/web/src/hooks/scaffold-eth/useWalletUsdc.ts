"use client";

import { useEffect, useState } from "react";

import { appChainById } from "@/scaffold.config";
import { readUsdcBalance } from "@/utils/scaffold-eth/usdc";
import { onUsdcChanged } from "@/utils/scaffold-eth/usdc-changed";

import { useWallet } from "@/components/scaffold-eth/WalletContext";

type Reading = { balance: number } | "loading" | "failed";

export function useWalletUsdc() {
  const { status, address: connected, network } = useWallet("now");
  const address = connected as `0x${string}` | undefined;
  const chain = appChainById(network);
  const [done, setDone] = useState<{
    for: string;
    reading: Exclude<Reading, "loading">;
  }>();
  const key = address && chain ? `${chain.id}:${address}` : undefined;

  // Counting up is how the balance is asked for again, after it changes
  const [version, setVersion] = useState(0);
  useEffect(() => onUsdcChanged(() => setVersion(current => current + 1)), []);

  useEffect(() => {
    if (!address || !chain || !key) return;
    let current = true;
    readUsdcBalance(chain, address)
      .then(balance => current && setDone({ for: key, reading: { balance } }))
      .catch(() => current && setDone({ for: key, reading: "failed" }));
    return () => {
      current = false;
    };
  }, [address, chain, key, version]);
  const reading: Reading = done && done.for === key ? done.reading : "loading";

  const onUnsupportedNetwork =
    Boolean(address) && network !== undefined && !chain;

  // Dynamic can keep a wallet's address after a reload while the wallet itself hasn't reconnected, and then it knows no
  // network. That wallet can't pay, so it counts as not connected, not as one on the wrong network.
  const isConnected = Boolean(address) && network !== undefined;

  return {
    connected: isConnected,
    chain,
    onUnsupportedNetwork,
    reading,
    isWaiting: status === "idle" || status === "loading",
  };
}
