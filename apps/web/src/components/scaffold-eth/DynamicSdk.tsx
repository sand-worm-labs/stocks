"use client";

import {
  EthereumWalletConnectors,
  isEthereumWallet,
} from "@dynamic-labs/ethereum";
import {
  DynamicContextProvider,
  DynamicUserProfile,
  getAuthToken,
  getMinAuthToken,
  useConnectWithOtp,
  useDynamicContext,
  useDynamicModals,
  useSocialAccounts,
} from "@dynamic-labs/sdk-react-core";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ONBOARDING_PATH } from "@/constants/onboarding";
import { TRADE_CHAIN } from "@/constants/trade";
import { DEFAULT_AFTER_SIGN_IN, SIGN_IN_PATH } from "@/lib/auth/config";
import { topUpGas } from "@/lib/wallet/gas";
import { APP_CHAINS } from "@/scaffold.config";
import { testnetClient } from "@/services/web3/testnet-client";
import { env } from "env.mjs";

import type { ApproveWith, Published, SendTransaction } from "./WalletContext";

// The networks the app works on, in the order they are offered: Base Sepolia, where testnet trading's USDC is free, then
// Base. Whatever else the dashboard has switched on, Ethereum included, isn't offered, unless none of these is on at all.
const APP_CHAIN_IDS: number[] = APP_CHAINS.map(({ id }) => id);

// The one file that imports Dynamic's SDK, which is large. It is fetched when a wallet is wanted (see DynamicProviders),
// so a page doesn't carry it to be shown.

const keepAppNetworks = <N extends { chainId: number | string }>(
  networks: N[]
) => {
  const kept = networks
    .filter(({ chainId }) => APP_CHAIN_IDS.includes(Number(chainId)))
    .sort(
      (first, second) =>
        APP_CHAIN_IDS.indexOf(Number(first.chainId)) -
        APP_CHAIN_IDS.indexOf(Number(second.chainId))
    );
  return kept.length ? kept : networks;
};

// A path on this site, or nowhere: a sign-in link can't be made to send people to another site
const toSafeNextPath = (next: string | null) =>
  next?.startsWith("/") && !next.startsWith("//") ? next : undefined;

type Publish = (value: Published | undefined) => void;

// Dynamic's full sign-in token as it is now. Only the full one lists the person's wallets (the minified one, which signs them in, leaves
// them out), so it is what shows a wallet is theirs, even one made after they signed in.
const readAuthToken = () => getAuthToken() ?? getMinAuthToken() ?? undefined;

// Dynamic's name for Google, from its ProviderEnum, which its React SDK doesn't pass on
const GOOGLE = "google" as Parameters<
  ReturnType<typeof useSocialAccounts>["signInWithSocialAccount"]
>[0];

// The connected wallet, if it is one that can pay on Base. Anything else is told so in words, not with an error from the SDK.
function findEthereumWallet(
  wallet: ReturnType<typeof useDynamicContext>["primaryWallet"]
) {
  if (!wallet || !isEthereumWallet(wallet))
    throw new Error("Connect a wallet that works on Base first");
  return wallet;
}

function Bridge({
  publish,
  resume,
  signingIn,
}: {
  publish: Publish;
  resume: () => void;
  signingIn: boolean;
}) {
  const {
    user,
    primaryWallet,
    network,
    showAuthFlow,
    setShowAuthFlow,
    setShowDynamicUserProfile,
    handleLogOut,
  } = useDynamicContext();
  const { setShowLinkNewWalletModal } = useDynamicModals();
  const { signInWithSocialAccount } = useSocialAccounts({
    onError: () =>
      toast.error("We couldn't sign you in with Google", {
        description: "Try again, or use your email.",
      }),
  });
  const { connectWithEmail, verifyOneTimePassword } = useConnectWithOtp();

  // The actions are reached through a ref, so that they are always the latest and a change to one isn't a reason to
  // tell the app again
  const actions = useRef({
    setShowAuthFlow,
    setShowDynamicUserProfile,
    setShowLinkNewWalletModal,
    handleLogOut,
    signInWithSocialAccount,
    connectWithEmail,
    verifyOneTimePassword,
  });

  // What approving uses, reached through a ref so it is always the wallet as it is now
  const wallet = useRef(primaryWallet);
  useLayoutEffect(() => {
    actions.current = {
      setShowAuthFlow,
      setShowDynamicUserProfile,
      setShowLinkNewWalletModal,
      handleLogOut,
      signInWithSocialAccount,
      connectWithEmail,
      verifyOneTimePassword,
    };
    wallet.current = primaryWallet;
  });
  const approve = useRef<ApproveWith>({
    switchChain: async chainId => {
      const current = findEthereumWallet(wallet.current);
      if (Number(await current.getNetwork()) !== chainId)
        await current.switchNetwork(chainId);
    },
    sign: async message => {
      const current = findEthereumWallet(wallet.current);
      const client = await current.getWalletClient();
      const address = current.address as `0x${string}`;
      return {
        address,
        signature: await client.signMessage({ account: address, message }),
      };
    },
  });

  const send = useRef<SendTransaction>(async ({ chainId, to, data }) => {
    const current = findEthereumWallet(wallet.current);
    if (Number(await current.getNetwork()) !== chainId)
      await current.switchNetwork(chainId);
    const account = current.address as `0x${string}`;
    // A test wallet starts with no ETH, so it is told what to press instead of "gas required exceeds allowance (0)"
    if (chainId === TRADE_CHAIN.id) {
      const balance = await testnetClient.getBalance({ address: account });
      if (balance === 0n)
        throw new Error("No gas. Press Get gas in Test USDC, then try again.");
    }
    const client = await current.getWalletClient();
    // The wallet is on the chain asked for by now, so viem has nothing to check the chain against
    return client.sendTransaction({ account, to, data, chain: null });
  });

  const getGas = useRef(async () => {
    const { address } = findEthereumWallet(wallet.current);
    return topUpGas(address, readAuthToken());
  });

  const isSignedIn = Boolean(user);
  const address = primaryWallet?.address;
  const connecting = signingIn || showAuthFlow;

  useEffect(() => {
    publish({
      approve: approve.current,
      send: send.current,
      getGas: getGas.current,
      isSignedIn,
      connecting,
      address,
      network,
      openSignIn: () => actions.current.setShowAuthFlow(true),
      signInWithGoogle: () =>
        void actions.current.signInWithSocialAccount(GOOGLE),
      sendEmailCode: email => actions.current.connectWithEmail(email),
      verifyEmailCode: async code => {
        await actions.current.verifyOneTimePassword(code);
      },
      linkWallet: () => actions.current.setShowLinkNewWalletModal(true),
      openProfile: () => actions.current.setShowDynamicUserProfile(true),
      signOut: async () => {
        await actions.current.handleLogOut();
      },
    });
  }, [publish, isSignedIn, connecting, address, network]);

  useEffect(() => () => publish(undefined), [publish]);

  const resumed = useRef(false);
  useEffect(() => {
    if (
      !isSignedIn ||
      resumed.current ||
      window.location.pathname !== SIGN_IN_PATH
    )
      return;
    resumed.current = true;
    resume();
  }, [isSignedIn, resume]);

  return isSignedIn ? <DynamicUserProfile /> : null;
}

export function DynamicSdk({ publish }: { publish: Publish }) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const environmentId = env.NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID;
  const starting = useRef(false);
  const [signingIn, setSigningIn] = useState(false);

  if (!environmentId) return null;

  const startSession = async () => {
    const token = getMinAuthToken();
    if (!token || starting.current) return;
    starting.current = true;
    setSigningIn(true);

    try {
      const leaving = await makeSession(token).catch(() => false);
      if (!leaving) setSigningIn(false);
    } finally {
      starting.current = false;
    }
  };

  const makeSession = async (token: string) => {
    const response = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!response.ok) {
      const { error } = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      toast.error("We couldn't sign you in", {
        description: error ?? "Try again in a moment.",
      });
      return false;
    }

    if (window.location.pathname === SIGN_IN_PATH) {
      const { onboarded } = (await response.json()) as { onboarded: boolean };
      const next = toSafeNextPath(
        new URLSearchParams(window.location.search).get("next")
      );
      router.replace(
        onboarded ? (next ?? DEFAULT_AFTER_SIGN_IN) : ONBOARDING_PATH
      );
      router.refresh();
      return true;
    }
    router.refresh();
    return false;
  };

  // A full reload, not a refresh: the browser's copy of pages drawn while signed in (their strategies) goes with the session
  const endSession = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.reload();
  };

  return (
    <DynamicContextProvider
      theme={
        resolvedTheme === "dark" || resolvedTheme === "light"
          ? resolvedTheme
          : "auto"
      }
      settings={{
        environmentId,
        appName: "Sandworm Stocks",
        appLogoUrl: "/logo.svg",
        walletConnectors: [EthereumWalletConnectors],
        networkValidationMode: "always",
        overrides: { evmNetworks: keepAppNetworks },
        events: { onAuthSuccess: startSession, onLogout: endSession },
      }}
    >
      <Bridge publish={publish} resume={startSession} signingIn={signingIn} />
    </DynamicContextProvider>
  );
}
