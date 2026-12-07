"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useReducer, useRef } from "react";

import { readAgentModel } from "@/lib/agent/model";
import { followDesign, stopDesign } from "@/lib/design/client";
import { paceSteps } from "@/lib/design/pace";
import { applyDesignStep, initialDesign } from "@/lib/design/state";
import { getErrorMessage } from "@/lib/strategies/client";
import type { DesignStep } from "@/types/design";

// How long the finished design stays as it is before the page becomes the strategy to confirm, so the last rule is seen landing
const SETTLE_MS = 900;

type Action = { kind: "step"; step: DesignStep } | { kind: "restart" };

function reduceDesign(state: typeof initialDesign, action: Action) {
  return action.kind === "restart"
    ? initialDesign
    : applyDesignStep(state, action.step);
}

/// A new strategy's design, followed from its first step to its last: each step drawn as it lands, then the page asked for again, when it is
/// the strategy to read and confirm. Leaving the page stops only the watching; the design goes on and is there when the person comes back.
export function useDesign(strategyId: string) {
  const router = useRouter();
  const [design, dispatch] = useReducer(reduceDesign, initialDesign);
  const [attempt, restart] = useReducer((count: number) => count + 1, 0);
  const isFinished = useRef(false);

  useEffect(() => {
    const stop = new AbortController();
    isFinished.current = false;

    async function follow() {
      const model = await readAgentModel();
      for await (const step of paceSteps(
        followDesign(strategyId, model, stop.signal),
        stop.signal
      )) {
        dispatch({ kind: "step", step });
        if (step.type === "done") isFinished.current = true;
      }
    }

    follow()
      .catch((error: unknown) => {
        if (stop.signal.aborted) return;
        dispatch({
          kind: "step",
          step: { type: "error", message: getErrorMessage(error) },
        });
      })
      .finally(() => {
        if (stop.signal.aborted || !isFinished.current) return;
        setTimeout(() => router.refresh(), SETTLE_MS);
      });
    return () => stop.abort();
  }, [strategyId, attempt, router]);

  const retry = useCallback(() => {
    dispatch({ kind: "restart" });
    restart();
  }, []);

  const stop = useCallback(() => {
    void stopDesign(strategyId).catch(() => undefined);
  }, [strategyId]);

  return { design, retry, stop };
}
