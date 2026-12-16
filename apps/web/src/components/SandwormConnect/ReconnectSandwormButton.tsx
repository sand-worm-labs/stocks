"use client";

import { PiArrowsClockwise } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { RECONNECT_LABEL } from "@/constants/sandworm-connect";
import { connectSandworm } from "@/lib/sandworm/connect";
import { cn } from "@/lib/utils";

// Beside a message that says the AI couldn't run because Sandworm needs connecting again: the one thing that puts it right
export function ReconnectSandwormButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={connectSandworm}
      className={cn(
        buttonVariants({ intent: "outline", size: "compact" }),
        "w-fit rounded-full px-4 py-1.5 text-[13px]",
        className
      )}
    >
      <PiArrowsClockwise size={15} aria-hidden="true" />
      {RECONNECT_LABEL}
    </button>
  );
}
