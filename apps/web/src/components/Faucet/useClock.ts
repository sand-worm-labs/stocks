"use client";

import { useEffect, useState } from "react";

import { CLOCK_TICK_MS } from "@/constants/faucet";

// The time now in seconds, worked out again every so often, so a countdown moves while the page is open
export function useNowSeconds(): bigint {
  const [now, setNow] = useState(() => BigInt(Math.floor(Date.now() / 1000)));
  useEffect(() => {
    const id = setInterval(
      () => setNow(BigInt(Math.floor(Date.now() / 1000))),
      CLOCK_TICK_MS
    );
    return () => clearInterval(id);
  }, []);
  return now;
}
