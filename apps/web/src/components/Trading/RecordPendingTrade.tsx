"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";

import { readPending, recordPending } from "@/lib/trade/pending";

// Records a trade the wallet made that wasn't written down when it was made, as soon as the strategy is looked at again. Shows nothing.
export function RecordPendingTrade({ strategyId }: { strategyId: string }) {
  const router = useRouter();

  useEffect(() => {
    const trade = readPending(strategyId);
    if (!trade) return;
    recordPending(strategyId, trade)
      .then(() => {
        toast.success("Your last trade is recorded");
        router.refresh();
      })
      // It is kept, and tried again the next time
      .catch(() => undefined);
  }, [strategyId, router]);

  return null;
}
