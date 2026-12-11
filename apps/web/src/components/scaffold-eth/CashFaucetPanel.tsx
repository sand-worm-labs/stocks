"use client";

import type { Address } from "viem";

import { buttonVariants } from "@/components/Button/Button";
import { ConnectWalletButton } from "@/components/scaffold-eth/ConnectWalletButton";
import { UsdcMark } from "@/components/UsdcMark/UsdcMark";
import { FAUCET_CHAIN } from "@/constants/faucet";
import { useCashFaucet } from "@/hooks/scaffold-eth/use-cash-faucet";
import { shortenAddress } from "@/lib/format";
import { cn } from "@/lib/utils";

import { CashClaimButton, formatUsdc } from "./CashClaimButton";
import { FaucetLoading } from "./FaucetLoading";
import { GetGasButton } from "./GetGasButton";

const FULL_WIDTH = "min-h-12 w-full text-[15px] font-medium";

export function CashFaucetPanel({
  faucet,
  onConnect,
}: {
  faucet: Address;
  onConnect: () => void;
}) {
  const { account, reading, isClaiming, claim, retry } = useCashFaucet(faucet);

  if (reading.status === "loading") return <FaucetLoading />;
  if (reading.status === "failed")
    return (
      <div
        role="alert"
        className="flex min-h-[19rem] flex-col items-center justify-center gap-4 text-center"
      >
        <p className="text-ink-400 text-sm">
          Couldn&apos;t read the faucet on {FAUCET_CHAIN.name}.
        </p>
        <button
          type="button"
          onClick={retry}
          className={buttonVariants({ intent: "outline", size: "sm" })}
        >
          Try again
        </button>
      </div>
    );

  const { symbol, balance, amountPerClaim } = reading.cash;
  const details = [
    { label: "Each claim", value: `${formatUsdc(amountPerClaim)} ${symbol}` },
    { label: "How often", value: "Once a day" },
    {
      label: "To",
      value: account ? shortenAddress(account) : "No wallet connected",
    },
  ];

  return (
    <div className="flex min-h-[19rem] flex-col gap-4">
      <div className="bg-hover-bg border-hover-border dark:border-border-tertiary flex items-center gap-3.5 rounded-xl border p-4 dark:bg-white/5">
        <UsdcMark className="size-10" />
        <div className="flex min-w-0 flex-col">
          <span className="text-ink-400 text-xs font-medium">Your balance</span>
          <span className="truncate text-[28px] leading-9 font-medium tracking-tight tabular-nums">
            {account ? formatUsdc(balance) : "—"}{" "}
            <span className="text-ink-400 text-base">{symbol}</span>
          </span>
        </div>
      </div>

      <dl className="text-[13px]">
        {details.map(({ label, value }) => (
          <div
            key={label}
            className="border-border-secondary dark:border-border-tertiary flex items-center justify-between gap-3 border-t py-2.5 first:border-t-0"
          >
            <dt className="text-ink-400">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-auto flex flex-col gap-2">
        {account ? (
          <CashClaimButton
            cash={reading.cash}
            isClaiming={isClaiming}
            onClaim={claim}
            className={FULL_WIDTH}
          />
        ) : (
          <ConnectWalletButton
            onClick={onConnect}
            className={cn(
              buttonVariants({ intent: "primary", size: "sm" }),
              FULL_WIDTH
            )}
          >
            Sign in to claim
          </ConnectWalletButton>
        )}
        <GetGasButton
          className={cn(
            buttonVariants({ intent: "outline", size: "sm" }),
            FULL_WIDTH,
            "gap-2 disabled:opacity-60"
          )}
        />
        <p className="text-ink-400 text-center text-xs">
          Test money with no value. The network fee takes a little test ETH.
        </p>
      </div>
    </div>
  );
}
