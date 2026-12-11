"use client";

import { PiCircleNotch } from "react-icons/pi";
import type { Address } from "viem";

import { useCashFaucet } from "@/hooks/scaffold-eth/use-cash-faucet";
import { env } from "env.mjs";

import { CashClaimButton } from "./CashClaimButton";
import { GetGasButton } from "./GetGasButton";

// The faucet's claim and the gas to pay for it, for wherever test USDC runs short, so nobody has to leave what they are doing. Nothing without
// a faucet or a wallet.
export function GetTestUsdcButton() {
  const faucet = env.NEXT_PUBLIC_CASH_FAUCET_ADDRESS as Address | undefined;
  if (!faucet) return null;
  return <ConnectedClaim faucet={faucet} />;
}

function ConnectedClaim({ faucet }: { faucet: Address }) {
  const { account, reading, isClaiming, claim, retry } = useCashFaucet(faucet);

  if (!account) return null;
  if (reading.status === "loading")
    return (
      <PiCircleNotch
        size={20}
        aria-label="Reading the faucet"
        className="text-ink-400 motion-safe:animate-spin"
      />
    );
  if (reading.status === "failed")
    return (
      <button
        type="button"
        onClick={retry}
        className="text-ink-400 text-sm hover:underline"
      >
        Faucet unavailable. Try again
      </button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <CashClaimButton
        cash={reading.cash}
        isClaiming={isClaiming}
        onClaim={claim}
      />
      <GetGasButton />
    </span>
  );
}
