"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { RULES_SAVED_EVENT } from "@/constants/rules";
import {
  getErrorMessage,
  goToVersion,
  listBacktests,
  listVersions,
  readBacktest,
} from "@/lib/strategies/client";
import type { Backtest, BacktestLine, Versions } from "@/types/versions";

// The page's address carries the picked backtest, so the Backtest and Report panels show the same one and a link opens on it
const PICKED_PARAM = "backtest";

/// The versions of a strategy's rules, and going back to one. Nothing is loaded when `isOn` is false.
export function useRuleVersions(strategyId: string, isOn: boolean) {
  const router = useRouter();
  const [kept, setKept] = useState<Versions>();
  const [isBusy, setIsBusy] = useState(false);

  const load = useCallback(() => {
    listVersions(strategyId)
      .then(setKept)
      // The panel is extra: the page still works without it
      .catch(() => undefined);
  }, [strategyId]);

  useEffect(() => {
    if (!isOn) return;
    load();
    // A change of rules may have started a new version
    window.addEventListener(RULES_SAVED_EVENT, load);
    return () => window.removeEventListener(RULES_SAVED_EVENT, load);
  }, [isOn, load]);

  const goTo = async (version: number) => {
    setIsBusy(true);
    try {
      const moved = await goToVersion(strategyId, version);
      setKept(moved);
      toast.success(`Back on v${version}. Every other version is kept.`);
      router.refresh();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  return { kept, isBusy, goTo };
}

/// Every backtest of a strategy, which one is shown, and the one picked, read whole. Nothing is loaded when `isOn` is false.
export function useRunVersions(strategyId: string, isOn: boolean) {
  const pathname = usePathname();
  const params = useSearchParams();
  const pickedId = params.get(PICKED_PARAM) ?? undefined;
  const [lines, setLines] = useState<BacktestLine[]>([]);
  const [picked, setPicked] = useState<Backtest>();

  useEffect(() => {
    if (!isOn) return;
    listBacktests(strategyId)
      .then(({ backtests }) => setLines(backtests))
      // The list is extra: the panel still shows the current backtest without it
      .catch(() => undefined);
  }, [isOn, strategyId]);

  useEffect(() => {
    if (!isOn || !pickedId) return;
    readBacktest(strategyId, pickedId)
      .then(setPicked)
      // The panel keeps showing the current backtest when the picked one can't be read
      .catch(() => undefined);
  }, [isOn, strategyId, pickedId]);

  const shownId = pickedId ?? lines.find(line => line.isShown)?.id;

  const pick = (id: string) => {
    const byDefault = lines.find(line => line.isShown);
    const next = new URLSearchParams(params.toString());
    if (id === byDefault?.id) next.delete(PICKED_PARAM);
    else next.set(PICKED_PARAM, id);
    const query = next.toString();
    // Not a navigation: the page is not drawn again, only the panels change
    window.history.replaceState(
      null,
      "",
      query ? `${pathname}?${query}` : pathname
    );
  };

  // Only the backtest that was read for the address, not one read for an earlier pick
  const result = picked?.id === pickedId ? picked?.result : undefined;
  return { lines, shownId, result, pick };
}
