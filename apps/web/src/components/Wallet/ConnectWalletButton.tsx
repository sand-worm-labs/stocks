"use client";

import type { ReactNode } from "react";

import { useWallet } from "./WalletContext";

// `onClick` runs before the wallet's own window opens, for whatever has to get out of its way
type ConnectWalletButtonProps = {
  className?: string;
  onClick?: () => void;
  children: ReactNode;
};

export function ConnectWalletButton({
  className,
  onClick,
  children,
}: ConnectWalletButtonProps) {
  const { status, isSignedIn, openSignIn, linkWallet, preload } = useWallet();

  if (status === "off") return null;

  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        onClick?.();
        if (isSignedIn) return linkWallet();
        openSignIn();
      }}
      onPointerEnter={() => preload("now")}
      onFocus={() => preload("now")}
    >
      {children}
    </button>
  );
}
