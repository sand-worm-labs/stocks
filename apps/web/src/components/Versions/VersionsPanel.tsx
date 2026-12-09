"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PiCaretDown, PiLinkSimple, PiStack } from "react-icons/pi";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import { RULES_SAVED_EVENT } from "@/constants/rules";
import {
  getErrorMessage,
  goToVersion,
  listVersions,
} from "@/lib/strategies/client";
import { cn } from "@/lib/utils";
import type { Versions } from "@/types/versions";

import { VersionCardView } from "./VersionCardView";

type VersionsPanelProps = {
  strategyId: string;
  // A strategy that trades keeps the rules it was bought with, so its versions are only read
  isTrading: boolean;
};

// Every version of a strategy, so a change of rules or stocks never loses what was found before: each version keeps its rules, research,
// backtest and report, and the person can go back to one. The Sources notebook belongs to no version and only grows.
export function VersionsPanel({ strategyId, isTrading }: VersionsPanelProps) {
  const router = useRouter();
  const [kept, setKept] = useState<Versions>();
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const load = useCallback(() => {
    listVersions(strategyId)
      .then(setKept)
      // The panel is extra: the page still works without it
      .catch(() => undefined);
  }, [strategyId]);

  useEffect(() => {
    load();
    // A change of rules may have started a new version
    window.addEventListener(RULES_SAVED_EVENT, load);
    return () => window.removeEventListener(RULES_SAVED_EVENT, load);
  }, [load]);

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

  if (!kept?.versions.length) return null;
  const count = kept.versions.length;

  return (
    <Card className="flex flex-col gap-3 p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(open => !open)}
          className="flex items-center gap-2 text-left"
        >
          <PiStack aria-hidden="true" size={18} className="text-ink-400" />
          <span className="text-[15px] font-medium">
            Version {kept.current}
            {count > 1 && <span className="text-ink-400"> of {count}</span>}
          </span>
          <PiCaretDown
            aria-hidden="true"
            className={cn(
              "text-ink-400 transition-transform",
              isOpen && "rotate-180"
            )}
          />
        </button>
        {kept.sources && (
          <a
            href={kept.sources}
            target="_blank"
            rel="noreferrer"
            className="text-ink-300 hover:text-ink-100 ml-auto inline-flex items-center gap-1 text-xs underline underline-offset-4"
          >
            <PiLinkSimple aria-hidden="true" />
            All sources
          </a>
        )}
      </div>
      <p className="text-ink-400 text-xs leading-5">
        Changing the rules or stocks after a backtest starts a new version.
        Nothing is deleted: each version keeps its research, backtest and
        report, and every source stays in one place.
      </p>
      {isOpen && (
        <ol className="flex flex-col gap-3">
          {kept.versions.map(card => (
            <VersionCardView
              key={card.version}
              card={card}
              isTrading={isTrading}
              isBusy={isBusy}
              onGoTo={version => void goTo(version)}
            />
          ))}
        </ol>
      )}
    </Card>
  );
}
