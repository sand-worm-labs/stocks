"use client";

import {
  type ComponentType,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { env } from "env.mjs";

import {
  type PreloadWhen,
  type Published,
  type Wallet,
  WalletProvider,
} from "./WalletContext";

const IDLE_TIMEOUT_MS = 3000;

// For a browser without requestIdleCallback
const IDLE_FALLBACK_MS = 1500;

type Intent = "signIn" | "google" | "linkWallet" | "profile";
type SdkProps = { publish: (value: Published | undefined) => void };

const notReadyYet = () =>
  Promise.reject(new Error("Sign-in is still loading. Try again in a moment"));

const rejectWithoutWallet = async () =>
  Promise.reject(new Error("Sign in first"));

const perform = (wallet: Published, intent: Intent) =>
  ({
    signIn: wallet.openSignIn,
    google: wallet.signInWithGoogle,
    linkWallet: wallet.linkWallet,
    profile: wallet.openProfile,
  })[intent]();

// Wallets are Dynamic's, and its SDK is large, so it isn't part of the page. It is fetched (see `useWallet`) when a page
// is about wallets, when someone signed in is likely to want theirs shown, or when someone reaches for the button that
// opens it. What it says is read through plain values, so the rest of the app never imports it, and a click that comes
// before it has arrived is kept and carried out when it does.
export function DynamicProviders({ children }: { children: ReactNode }) {
  const environmentId = env.NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID;
  const [Sdk, setSdk] = useState<ComponentType<SdkProps>>();
  const [live, setLive] = useState<Published>();
  const [isRequested, setIsRequested] = useState(false);
  const requested = useRef(false);
  const pending = useRef<Intent>(undefined);
  const liveRef = useRef(live);
  useLayoutEffect(() => {
    liveRef.current = live;
  });

  const load = useCallback(() => {
    if (!environmentId || requested.current) return;

    requested.current = true;
    setIsRequested(true);
    import("./DynamicSdk")
      .then(({ DynamicSdk }) => setSdk(() => DynamicSdk))
      .catch(() => {
        requested.current = false;
        setIsRequested(false);
      });
  }, [environmentId]);

  const preload = useCallback(
    (when: PreloadWhen) => {
      if (when === "now") {
        load();
        return () => undefined;
      }
      if (typeof requestIdleCallback === "function") {
        const id = requestIdleCallback(load, { timeout: IDLE_TIMEOUT_MS });
        return () => cancelIdleCallback(id);
      }

      const id = setTimeout(load, IDLE_FALLBACK_MS);
      return () => clearTimeout(id);
    },
    [load]
  );

  // A click on something that needs the SDK before it is there: fetch it, and do the click when it arrives
  const act = useCallback(
    (intent: Intent) => {
      if (liveRef.current) return perform(liveRef.current, intent);

      pending.current = intent;
      load();
    },
    [load]
  );

  useEffect(() => {
    if (!live || !pending.current) return;

    const intent = pending.current;
    pending.current = undefined;
    perform(live, intent);
  }, [live]);

  const value = useMemo<Wallet>(
    () => ({
      status: !environmentId
        ? "off"
        : live
          ? "ready"
          : isRequested
            ? "loading"
            : "idle",
      isSignedIn: live?.isSignedIn ?? false,
      connecting: live?.connecting ?? false,
      approve: live?.approve ?? {
        switchChain: rejectWithoutWallet,
        sign: rejectWithoutWallet,
      },
      send: live?.send ?? rejectWithoutWallet,
      getGas: live?.getGas ?? rejectWithoutWallet,
      address: live?.address,
      network: live?.network,
      preload,
      openSignIn: () => act("signIn"),
      signInWithGoogle: () => act("google"),
      // A code is asked for from a page that wanted the SDK as it opened, so it is there; if it isn't yet, the person is told to try again
      sendEmailCode: (email: string) =>
        liveRef.current?.sendEmailCode(email) ?? notReadyYet(),
      verifyEmailCode: (code: string) =>
        liveRef.current?.verifyEmailCode(code) ?? notReadyYet(),
      linkWallet: () => act("linkWallet"),
      openProfile: () => act("profile"),
      signOut: async () => {
        await liveRef.current?.signOut();
      },
    }),
    [environmentId, live, isRequested, preload, act]
  );

  return (
    <WalletProvider value={value}>
      {children}
      {Sdk && <Sdk publish={setLive} />}
    </WalletProvider>
  );
}
