"use client";

import { PiCircleNotch } from "react-icons/pi";
import { formatUnits } from "viem";

import { buttonVariants } from "@/components/Button/Button";
import { USDC_DECIMALS } from "@/scaffold.config";
import {
  isReady,
  computeReadyAt,
  waitText,
} from "@/utils/scaffold-eth/claim-status";
import type { CashState } from "@/utils/scaffold-eth/read-cash";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import { useNowSeconds } from "./useClock";

export const formatUsdc = (value: bigint) =>
  formatAmount(Number(formatUnits(value, USDC_DECIMALS)));

type CashClaimButtonProps = {
  cash: CashState;
  isClaiming: boolean;
  onClaim: () => void;
  className?: string;
};

// Claims the test USDC, or says why it can't be claimed now
export function CashClaimButton({
  cash,
  isClaiming,
  onClaim,
  className,
}: CashClaimButtonProps) {
  const now = useNowSeconds();
  const { symbol, amountPerClaim, cooldownSeconds, lastClaim, remaining } =
    cash;
  const isOut = remaining < amountPerClaim;
  const ready = isReady(lastClaim, now, cooldownSeconds);
  const canClaim = ready && !isOut;

  const label = () => {
    if (isClaiming) return "Claiming…";
    if (isOut) return "Faucet is empty";
    if (!ready)
      return `Again in ${waitText(computeReadyAt(lastClaim, cooldownSeconds) - now)}`;
    return `Claim ${formatUsdc(amountPerClaim)} ${symbol}`;
  };

  return (
    <button
      type="button"
      disabled={isClaiming || !canClaim}
      onClick={onClaim}
      className={cn(
        buttonVariants({
          intent: canClaim ? "primary" : "outline",
          size: "sm",
        }),
        "flex-none gap-2 disabled:cursor-default disabled:opacity-60",
        className
      )}
    >
      {isClaiming && (
        <PiCircleNotch
          size={16}
          aria-hidden="true"
          className="motion-safe:animate-spin"
        />
      )}
      {label()}
    </button>
  );
}
