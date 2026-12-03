"use client";

import { useEffect, useState } from "react";

import { type Standings, standingsFrom } from "@/lib/rules/standings";

const NONE: Standings = new Map();

// Asks the API how a strategy's rules stand. Only asked when there is a rule the web app can't read for itself.
export function useRuleStandings(strategyId: string, isNeeded: boolean) {
  const [standings, setStandings] = useState(NONE);

  useEffect(() => {
    if (!isNeeded) return;
    const stop = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(
          `/api/strategies/${encodeURIComponent(strategyId)}/rules`,
          { cache: "no-store", signal: stop.signal }
        );
        if (!response.ok) return;
        const { rules } = (await response.json()) as {
          rules: Parameters<typeof standingsFrom>[0];
        };
        setStandings(standingsFrom(rules));
      } catch {
        // The rules are still listed; they only go without today's reading
      }
    };
    void load();
    return () => stop.abort();
  }, [strategyId, isNeeded]);

  return standings;
}
