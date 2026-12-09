"use client";

import { useState } from "react";
import { PiDrop, PiX } from "react-icons/pi";
import type { Address } from "viem";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FancyIcon } from "@/components/ui/fancy-icon";
import { NOT_SET_UP } from "@/constants/faucet";
import { cn } from "@/lib/utils";
import { headerIconButtonClassName } from "@/styles/interactive";
import { env } from "env.mjs";

import { CashFaucetPanel } from "./CashFaucetPanel";

// The faucet, opened over whatever page the person is on. The chain is only read once it is open.
export function FaucetDialog() {
  const [open, setOpen] = useState(false);
  const faucet = env.NEXT_PUBLIC_CASH_FAUCET_ADDRESS as Address | undefined;
  // Connecting opens the wallet's own window, which can't be used from behind this one
  const close = () => setOpen(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        title="Get test USDC"
        data-tour="faucet"
        className={cn(
          headerIconButtonClassName,
          "gap-1.5 text-sm font-medium lg:w-auto lg:px-3.5"
        )}
      >
        <PiDrop size={22} aria-hidden="true" />
        <span className="sr-only lg:not-sr-only">Test USDC</span>
      </DialogTrigger>
      <DialogContent className="max-w-[420px] *:shrink-0">
        <div className="flex items-center gap-3">
          <FancyIcon name="funds" size={44} />
          <div className="flex min-w-0 flex-1 flex-col">
            <DialogTitle>Get test USDC</DialogTitle>
            <DialogDescription>
              Free on Base Sepolia, to try a strategy with
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close"
            className={cn(headerIconButtonClassName, "flex-none self-start")}
          >
            <PiX size={18} aria-hidden="true" />
          </DialogClose>
        </div>
        {faucet ? (
          <CashFaucetPanel faucet={faucet} onConnect={close} />
        ) : (
          <p className="text-ink-400 text-sm">{NOT_SET_UP}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
