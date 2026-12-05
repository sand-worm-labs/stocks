"use client";

import { PiCircleNotch } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { ConnectWalletButton } from "@/components/scaffold-eth/ConnectWalletButton";
import { useWallet } from "@/components/scaffold-eth/WalletContext";
import { cn } from "@/lib/utils";

type WalletTradeButtonProps = {
  label: string;
  // Where a trade under way has got to
  step?: string;
  disabled?: boolean;
  intent?: "dark" | "danger";
  onClick: () => void;
  // Runs as the wallet's own window opens, for a dialog that has to get out of its way
  onConnect?: () => void;
};

// The button that trades: it asks for a wallet first, and says where the trade has got to while it runs
export function WalletTradeButton({
  label,
  step,
  disabled,
  intent = "dark",
  onClick,
  onConnect,
}: WalletTradeButtonProps) {
  const { address } = useWallet("now");
  const className = cn(
    buttonVariants({ intent, size: "compact" }),
    "gap-2 disabled:cursor-not-allowed disabled:opacity-50"
  );

  if (!address)
    return (
      <ConnectWalletButton className={className} onClick={onConnect}>
        Connect your wallet
      </ConnectWalletButton>
    );

  return (
    <button
      type="button"
      disabled={disabled || Boolean(step)}
      aria-busy={Boolean(step)}
      onClick={onClick}
      className={className}
    >
      {step && (
        <PiCircleNotch
          aria-hidden="true"
          className="motion-safe:animate-spin"
        />
      )}
      <span aria-live="polite">{step ?? label}</span>
    </button>
  );
}
