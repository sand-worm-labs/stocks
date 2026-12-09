"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useWallet } from "@/components/scaffold-eth/WalletContext";
import {
  getErrorMessage,
  planWalletTrade,
  type WalletTradePlan,
  type WalletTradeRequest,
} from "@/lib/strategies/client";
import {
  forgetPending,
  keepPending,
  readPending,
  recordPending,
} from "@/lib/trade/pending";
import { testnetClient } from "@/services/web3/testnet-client";
import { announceUsdcChanged } from "@/utils/scaffold-eth/usdc-changed";

// Blocks to wait past an approval, so the node the wallet asks next has seen it
const APPROVAL_CONFIRMATIONS = 2;

// Makes a trade from the person's wallet: the API plans it, the wallet signs each transaction, and the API records what the chain says
// happened. `step` says where it has got to, and is empty when nothing is going on.
export function useWalletTrade(strategyId: string) {
  const router = useRouter();
  const { address, send } = useWallet("now");
  const [step, setStep] = useState<string>();

  // Answers with the plan that was carried out. Throws with a message fit to show.
  const trade = async (
    request: WalletTradeRequest
  ): Promise<WalletTradePlan> => {
    if (!address) throw new Error("Connect your wallet first");
    try {
      const earlier = readPending(strategyId);
      if (earlier) {
        setStep("Recording your last trade…");
        await recordPending(strategyId, earlier);
      }

      setStep("Getting the price…");
      const plan = await planWalletTrade(strategyId, {
        ...request,
        wallet: address,
      });
      for (const [index, call] of plan.calls.entries()) {
        const isTrade = call.isTrade ?? index === plan.calls.length - 1;
        const count =
          plan.calls.length > 1
            ? ` (${index + 1} of ${plan.calls.length})`
            : "";
        setStep(`${call.label}: confirm in your wallet${count}`);
        const sent = await send({
          chainId: plan.chainId,
          to: call.to,
          data: call.data,
        });
        // Kept before waiting: from here the money may move whatever happens to this page
        if (isTrade)
          keepPending(strategyId, {
            hash: sent,
            isClosing: request.action === "close",
          });

        setStep("Waiting for the network…");
        const receipt = await testnetClient.waitForTransactionReceipt({
          hash: sent,
          confirmations: isTrade ? 1 : APPROVAL_CONFIRMATIONS,
        });
        if (receipt.status !== "success") {
          forgetPending(strategyId);
          throw new Error(
            "The network turned it down, often because the price moved. Nothing was traded; try again"
          );
        }
        // Written down as each trade is mined, so a second one that is turned down leaves the first recorded
        if (isTrade) {
          setStep("Recording it…");
          await recordPending(strategyId, {
            hash: sent,
            isClosing: request.action === "close",
          });
        }
      }

      announceUsdcChanged();
      router.refresh();
      return plan;
    } finally {
      setStep(undefined);
    }
  };

  return { trade, step, isTrading: step !== undefined, address };
}

// A wallet that is turned down says so in a long line with the request in it; the first line is what a person needs
export const tradeError = (error: unknown) =>
  getErrorMessage(error).split("\n")[0]?.slice(0, 200);
