"use client";

import { buttonVariants } from "@/components/Button/Button";
import { useWallet } from "@/components/scaffold-eth/WalletContext";

// Takes the place of a button that needs a wallet while there is none
export function ConnectToInvest() {
  const { status, isSignedIn, openSignIn, linkWallet } = useWallet("now");

  if (status === "off")
    return <p className="text-ink-400 text-sm">Wallets aren&apos;t set up.</p>;

  return (
    <button
      type="button"
      onClick={isSignedIn ? linkWallet : openSignIn}
      className={buttonVariants({
        intent: "dark",
        size: "compact",
        className: "h-11 w-full",
      })}
    >
      Connect wallet
    </button>
  );
}
