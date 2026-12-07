"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { Address } from "viem";

import { useWallet } from "@/components/scaffold-eth/WalletContext";
import { FAUCET_CHAIN } from "@/constants/faucet";
import { testnetClient } from "@/services/web3/testnet-client";
import { buildCashClaimCall } from "@/utils/scaffold-eth/cash-claim-call";
import { type CashState, readCash } from "@/utils/scaffold-eth/read-cash";
import {
  announceUsdcChanged,
  onUsdcChanged,
} from "@/utils/scaffold-eth/usdc-changed";

type Reading =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; cash: CashState };

// The cash faucet as the connected wallet stands with it, and a way to claim. The numbers are read again after the claim lands.
export function useCashFaucet(faucet: Address) {
  const { status, address, send } = useWallet("now");
  const account = address as Address | undefined;
  // Until the wallet has said who is connected, there is nobody to read for
  const isWaiting = status === "idle" || status === "loading";
  const key = `${faucet}:${account ?? ""}`;
  const [done, setDone] = useState<{ for: string; reading: Reading }>();
  const [isClaiming, setIsClaiming] = useState(false);

  // Counting up is how the numbers are asked for again: after a claim lands here or elsewhere on the page, or to try again
  const [version, setVersion] = useState(0);
  const readAgain = useCallback(() => setVersion(current => current + 1), []);
  useEffect(() => onUsdcChanged(readAgain), [readAgain]);

  useEffect(() => {
    if (isWaiting) return;
    let isCurrent = true;
    readCash(faucet, account)
      .then(
        cash =>
          isCurrent && setDone({ for: key, reading: { status: "ready", cash } })
      )
      .catch(() => {
        if (!isCurrent) return;
        // Numbers already on show are kept when reading them again fails
        setDone(last => {
          if (last?.for === key && last.reading.status === "ready") return last;
          return { for: key, reading: { status: "failed" } };
        });
      });
    return () => {
      isCurrent = false;
    };
  }, [faucet, account, key, isWaiting, version]);

  const reading: Reading =
    done && done.for === key ? done.reading : { status: "loading" };

  const retry = useCallback(() => {
    setDone(undefined);
    readAgain();
  }, [readAgain]);

  const claim = useCallback(async () => {
    setIsClaiming(true);
    try {
      const { to, data } = buildCashClaimCall(faucet);
      const hash = await send({ chainId: FAUCET_CHAIN.id, to, data });
      toast("Claiming…", {
        description: "Waiting for the network to confirm it.",
      });
      const receipt = await testnetClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success")
        throw new Error("The network turned the claim down.");
      toast.success("Claimed test USDC");
      announceUsdcChanged();
    } catch (error) {
      toast.error("Couldn't claim", { description: getMessage(error) });
    } finally {
      setIsClaiming(false);
    }
  }, [faucet, send]);

  return { account, reading, isClaiming, claim, retry };
}

// A wallet that is turned down says so in a long line with the request in it; the first line is what a person needs
function getMessage(error: unknown): string {
  const message =
    error instanceof Error ? error.message : "Try again in a moment.";
  return message.split("\n")[0]?.slice(0, 160) ?? message;
}
