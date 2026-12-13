"use client";

import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useRef } from "react";

import { useWallet } from "@/components/scaffold-eth/WalletContext";
import { SIGN_IN_PATH } from "@/lib/auth/config";

// Opens sign-in as a popup over the page they're on. Where the popup can't help (wallets aren't set up, or the wallet
// already thinks they're in), the sign-in page does, and brings them back to `next`.
export function useAskToSignIn(next: string) {
  const router = useRouter();
  const wallet = useWallet("idle");

  // Read through a ref, so the function handed out stays the same one while the wallet loads
  const latest = useRef(wallet);
  useLayoutEffect(() => {
    latest.current = wallet;
  });

  return useCallback(() => {
    const { status, isSignedIn, openSignIn } = latest.current;
    if (status === "off" || isSignedIn) {
      router.push(`${SIGN_IN_PATH}?next=${encodeURIComponent(next)}`);
      return;
    }
    openSignIn();
  }, [router, next]);
}
