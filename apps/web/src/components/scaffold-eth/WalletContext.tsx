"use client";

import { createContext, useContext, useEffect } from "react";

// Where Dynamic's wallet SDK stands. "off": wallets aren't set up (no environment ID). "idle": set up, the SDK not asked
// for yet. "loading": its code is on the way. "ready": it is running and what it says is below.
type WalletStatus = "off" | "idle" | "loading" | "ready";

// What the SDK tells the rest of the app, as plain values, so that nothing outside the one file that loads the SDK has to
// import it, and the pages that only mention a wallet don't carry its weight
// What approving a strategy to trade takes of the wallet that is connected. Neither moves any money. Each fails with a message fit to show:
// no wallet that can do it, or the person turning the request down.
export type ApproveWith = {
  switchChain: (chainId: number) => Promise<void>;
  sign: (
    message: string
  ) => Promise<{ address: `0x${string}`; signature: `0x${string}` }>;
};

// Sends one transaction from the connected wallet, on the chain asked for, and answers with its hash. The person confirms it in their wallet, or turns it down.
export type SendTransaction = (transaction: {
  chainId: number;
  // Left out for a transaction that makes a contract
  to?: `0x${string}`;
  data: `0x${string}`;
}) => Promise<`0x${string}`>;

export type Published = {
  approve: ApproveWith;
  send: SendTransaction;
  // Asks for the connected wallet's test ETH, and answers with the API's status or why it couldn't be asked
  getGas: () => Promise<string>;
  isSignedIn: boolean;
  connecting: boolean;
  address?: string;
  network?: number | string;
  openSignIn: () => void;
  // Signing in without a wallet of their own: Dynamic makes one for the person. Google opens Google's own page; email sends a code that
  // `verifyEmailCode` takes. Each fails with a message fit to show.
  signInWithGoogle: () => void;
  sendEmailCode: (email: string) => Promise<void>;
  verifyEmailCode: (code: string) => Promise<void>;
  linkWallet: () => void;
  openProfile: () => void;
  signOut: () => Promise<void>;
};

export type PreloadWhen = "now" | "idle";

export type Wallet = Pick<
  Published,
  | "isSignedIn"
  | "connecting"
  | "address"
  | "network"
  | "openSignIn"
  | "signInWithGoogle"
  | "sendEmailCode"
  | "verifyEmailCode"
  | "linkWallet"
  | "openProfile"
  | "signOut"
  | "approve"
  | "send"
  | "getGas"
> & {
  status: WalletStatus;
  preload: (when: PreloadWhen) => () => void;
};

const NOTHING = () => undefined;
const NO_WALLET = async () => Promise.reject(new Error("Sign in first"));

const WalletContext = createContext<Wallet>({
  status: "off",
  isSignedIn: false,
  connecting: false,
  approve: { switchChain: NO_WALLET, sign: NO_WALLET },
  send: NO_WALLET,
  getGas: NO_WALLET,
  preload: () => NOTHING,
  openSignIn: NOTHING,
  signInWithGoogle: NOTHING,
  sendEmailCode: NO_WALLET,
  verifyEmailCode: NO_WALLET,
  linkWallet: NOTHING,
  openProfile: NOTHING,
  signOut: async () => undefined,
});

export const WalletProvider = WalletContext.Provider;

export function useWallet(load?: PreloadWhen) {
  const wallet = useContext(WalletContext);
  const { preload } = wallet;

  useEffect(() => (load ? preload(load) : undefined), [load, preload]);

  return wallet;
}
