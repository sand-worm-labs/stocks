"use client";

import { useState } from "react";
import { PiCircleNotch, PiGasPump } from "react-icons/pi";
import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { cn } from "@/lib/utils";

import { useWallet } from "./WalletContext";

const OUTLINE = cn(
  buttonVariants({ intent: "outline", size: "sm" }),
  "flex-none gap-2 disabled:cursor-default disabled:opacity-60"
);

const NOT_GIVEN: Record<string, string> = {
  limited: "There is none to give right now. Try again later.",
  off: "Gas isn't set up here.",
};

function announce(status: string) {
  if (status === "sent") return toast.success("Gas sent to your wallet");
  if (status === "enough") return toast("Your wallet already has enough gas");
  const reason = NOT_GIVEN[status] ?? status;
  return toast.error("Couldn't get gas", { description: reason });
}

type GetGasButtonProps = {
  className?: string;
  labelClassName?: string;
};

// Asks for the test ETH that pays the network fee. Nothing without a wallet.
export function GetGasButton({
  className = OUTLINE,
  labelClassName,
}: GetGasButtonProps) {
  const { address, getGas } = useWallet();
  const [isGetting, setIsGetting] = useState(false);

  if (!address) return null;

  const get = async () => {
    setIsGetting(true);
    const status = await getGas().catch((error: Error) => error.message);
    announce(status);
    setIsGetting(false);
  };

  return (
    <button
      type="button"
      title="Get gas"
      disabled={isGetting}
      onClick={get}
      className={className}
    >
      {isGetting ? (
        <PiCircleNotch
          size={18}
          aria-hidden="true"
          className="motion-safe:animate-spin"
        />
      ) : (
        <PiGasPump size={18} aria-hidden="true" />
      )}
      <span className={labelClassName}>
        {isGetting ? "Getting gas…" : "Get gas"}
      </span>
    </button>
  );
}
