"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { RULES_SAVED_EVENT } from "@/constants/rules";
import type { RuleSpec } from "@/lib/rules/spec";
import type { StrategyRow } from "@/types/rules";

const POLL_MS = 5000;
// After the person's own change, the page asks again for itself; until it has, what the server holds is ahead of what is shown
const QUIET_MS = 10_000;

// The rules and the summary beside them as one string. Only each row's label and value, so key order can't read as a change.
const asShown = (rules: RuleSpec[], summary: StrategyRow[] = []) =>
  JSON.stringify([rules, summary.map(({ label, value }) => [label, value])]);

// Watches the rules of a strategy still being looked over, and asks for the page again when they are changed from somewhere else: the person's
// AI, through the MCP, edits them while the page is open. It says so, so a rule that moved isn't a surprise.
export function RulesWatcher({
  id,
  rules,
  summary,
}: {
  id: string;
  rules: RuleSpec[];
  summary: StrategyRow[];
}) {
  const router = useRouter();
  const shown = useRef(asShown(rules, summary));
  const quietUntil = useRef(0);

  useEffect(() => {
    shown.current = asShown(rules, summary);
  }, [rules, summary]);

  useEffect(() => {
    const startQuiet = () => void (quietUntil.current = Date.now() + QUIET_MS);
    window.addEventListener(RULES_SAVED_EVENT, startQuiet);

    const look = async () => {
      if (document.hidden || Date.now() < quietUntil.current) return;
      try {
        const response = await fetch(
          `/api/strategies/${encodeURIComponent(id)}/rules`,
          { cache: "no-store" }
        );
        if (!response.ok) return;
        const kept = (await response.json()) as {
          rules: { setting?: RuleSpec }[];
          summary: StrategyRow[];
        };
        const settings = kept.rules.flatMap(({ setting }) => setting ?? []);
        if (asShown(settings, kept.summary) === shown.current) return;

        quietUntil.current = Date.now() + QUIET_MS;
        toast.info("Your strategy was changed");
        router.refresh();
      } catch {}
    };

    const timer = setInterval(look, POLL_MS);
    return () => {
      window.removeEventListener(RULES_SAVED_EVENT, startQuiet);
      clearInterval(timer);
    };
  }, [id, router]);

  return null;
}
