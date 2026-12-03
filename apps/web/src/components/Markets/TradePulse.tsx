"use client";

import { useEffect, useState } from "react";

import { TRADE_SIDE, type TradeSide } from "@/lib/money/trade.constants";
import { cn } from "@/lib/utils";

const SHOWN_MS = 2500;

export function TradePulse({ at, side }: { at?: number; side?: TradeSide }) {
  const [over, setOver] = useState<number>();

  useEffect(() => {
    if (!at) return;
    const timer = setTimeout(() => setOver(at), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [at]);

  if (!at || over === at) return null;

  const colour = side === TRADE_SIDE.buy ? "bg-emerald-500" : "bg-red-500";

  return (
    <span aria-hidden="true" className="relative flex size-2 flex-none">
      <span
        className={cn(
          "absolute inline-flex size-full animate-ping rounded-full opacity-70",
          colour
        )}
      />
      <span
        className={cn("relative inline-flex size-2 rounded-full", colour)}
      />
    </span>
  );
}
