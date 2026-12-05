"use client";

import Link from "next/link";
import { useState } from "react";
import { PiCircleNotch } from "react-icons/pi";
import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { useWalletCalls } from "@/hooks/scaffold-eth/use-wallet-calls";
import { tradeError } from "@/hooks/scaffold-eth/use-wallet-trade";
import { confirmBasketDeploy, planBasketDeploy } from "@/lib/invest/client";

const SMALL = { size: "compact", className: "h-10 px-5" } as const;

// A draft basket can still be changed, or deployed so that money can go into it
export function DraftActions({
  id,
  onDeployed,
}: {
  id: string;
  onDeployed: () => void;
}) {
  const { run, step, isSending, address } = useWalletCalls();
  // The list learns of it from the indexer a little later: it must not be deployed twice in between
  const [isDeployed, setIsDeployed] = useState(false);

  const deploy = async () => {
    try {
      await run(
        wallet => planBasketDeploy(id, wallet),
        (hash, wallet) => confirmBasketDeploy(id, wallet, hash)
      );
      setIsDeployed(true);
      toast.success("Deployed. It shows as live in a minute or so");
      onDeployed();
    } catch (error) {
      toast.error("It wasn't deployed", { description: tradeError(error) });
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={deploy}
        disabled={!address || isSending || isDeployed}
        aria-busy={isSending}
        title="Once deployed it can't be changed"
        className={buttonVariants({
          ...SMALL,
          intent: "primary",
          className: "h-10 gap-2 px-5 disabled:opacity-50",
        })}
      >
        {isSending && (
          <PiCircleNotch aria-hidden="true" className="animate-spin" />
        )}
        {isDeployed ? "Deployed" : "Deploy"}
      </button>
      <Link
        href={`/baskets/${id}`}
        className={buttonVariants({ ...SMALL, intent: "outline" })}
      >
        Edit
      </Link>
      {!address && (
        <span className="text-ink-400 w-full text-xs">
          Connect your wallet to deploy
        </span>
      )}
      {step && (
        <span role="status" className="text-ink-400 w-full text-xs">
          {step}
        </span>
      )}
    </>
  );
}
