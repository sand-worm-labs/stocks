"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import { routeHref, ROUTES } from "@/config/routes";
import { useAskToSignIn } from "@/hooks/use-ask-to-sign-in";
import { dropPendingBrief, keepPendingBrief } from "@/lib/brief/pending";
import { needsConnect } from "@/lib/sandworm/connect";
import {
  ApiError,
  createStrategy,
  getErrorMessage,
} from "@/lib/strategies/client";

// A 401 that asks to connect Sandworm is answered elsewhere; any other means nobody is signed in
const isSignedOut = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 401 &&
  !needsConnect(error.status, error.message);

// Makes a strategy from an idea and opens it, where the person's AI designs it in front of them. It can only be started once at a time: from the press until the page has changed,
// `busy` is true and a second press does nothing, so one idea can't make two strategies.
export function useStartStrategy() {
  const router = useRouter();
  const askToSignIn = useAskToSignIn(ROUTES.home.path);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const start = useCallback(
    async (brief: string) => {
      if (started.current) return;
      started.current = true;
      setBusy(true);
      try {
        const { id } = await createStrategy(brief);
        dropPendingBrief();
        router.push(routeHref("portfolio", undefined, id) ?? "/strategies");
        // The layout lists the strategies, and a push alone wouldn't read it again
        router.refresh();
      } catch (error) {
        started.current = false;
        setBusy(false);
        if (isSignedOut(error)) {
          keepPendingBrief(brief);
          askToSignIn();
          return;
        }
        toast.error("Couldn't start your strategy", {
          description: getErrorMessage(error),
        });
      }
    },
    [router, askToSignIn]
  );

  return { start, busy };
}
