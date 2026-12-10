"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import { routeHref } from "@/config/routes";
import { createStrategy, getErrorMessage } from "@/lib/strategies/client";

// Makes a strategy from an idea and opens it, where the person's AI designs it in front of them. It can only be started once at a time: from the press until the page has changed,
// `busy` is true and a second press does nothing, so one idea can't make two strategies.
export function useStartStrategy() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const start = useCallback(
    async (brief: string) => {
      if (started.current) return;
      started.current = true;
      setBusy(true);
      try {
        const { id } = await createStrategy(brief);
        router.push(routeHref("portfolio", undefined, id) ?? "/strategies");
        // The layout lists the strategies, and a push alone wouldn't read it again
        router.refresh();
      } catch (error) {
        toast.error("Couldn't start your strategy", {
          description: getErrorMessage(error),
        });
        started.current = false;
        setBusy(false);
      }
    },
    [router]
  );

  return { start, busy };
}
