"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

// Asks for the page again once the agent's work ends: it may have renamed the strategy or changed anything else the page shows.
export function useRefreshWhenDone(isWorking: boolean) {
  const router = useRouter();
  const wasWorking = useRef(isWorking);
  useEffect(() => {
    const isDone = wasWorking.current && !isWorking;
    wasWorking.current = isWorking;
    if (isDone) router.refresh();
  }, [isWorking, router]);
}
