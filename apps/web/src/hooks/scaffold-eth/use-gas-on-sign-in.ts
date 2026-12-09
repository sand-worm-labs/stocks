"use client";

import { useEffect, useRef } from "react";

import { topUpGas } from "@/lib/wallet/gas";

/// Gives a signed-in person's wallet its test ETH as soon as the wallet is known, so the first claim or trade doesn't wait for it. The API gives
/// it only to a wallet that holds too little, so asking on every visit is what reaches everyone, those who signed up before this included.
/// Each wallet is asked for once while the page is open.
export function useGasOnSignIn(
  isSignedIn: boolean,
  address: string | undefined,
  readToken: () => string | undefined
) {
  const asked = useRef(new Set<string>());

  useEffect(() => {
    if (!isSignedIn || !address) return;
    const wallet = address.toLowerCase();
    if (asked.current.has(wallet)) return;
    asked.current.add(wallet);
    void topUpGas(address, readToken());
  }, [isSignedIn, address, readToken]);
}
