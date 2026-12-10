"use client";

import { useEffect, useRef } from "react";

import { topUpGas } from "@/lib/wallet/gas";

// A new account asks before its session is made, and a send can fail, so it asks again rather than leaving the wallet empty
const ATTEMPTS = 6;
const RETRY_MS = 5_000;
// The API's answers that leave nothing to ask again for
const SETTLED = new Set(["sent", "enough", "off"]);

async function askForGas(address: string, readToken: () => string | undefined) {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const status = await topUpGas(address, readToken());
    if (SETTLED.has(status)) return;
    await new Promise(resolve => setTimeout(resolve, RETRY_MS));
  }
}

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
    void askForGas(address, readToken);
  }, [isSignedIn, address, readToken]);
}
