"use client";

import { useRouter } from "next/navigation";
import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { FlowLayout } from "@/components/Flow/FlowLayout";
import { StrategyNotebook } from "@/components/Notebook/StrategyNotebook";

import { RESEARCH_EVENT } from "@/constants/research";
import { type Tone } from "@/constants/tone";
import { useIdeaCoverage } from "@/hooks/use-idea-coverage";
import {
  confirmRules,
  errorMessage,
  finishResearch,
  skipResearch,
} from "@/lib/strategies/client";
import { cn } from "@/lib/utils";

import type { AgentStep } from "@/types/agent";
import type { WorkspacePhase } from "@/types/ui";
import { CoverageNotice, CoverageStrip } from "./CoverageNotice";
import { DraftHeader } from "./DraftHeader";
import { DraftFlowProvider } from "./DraftFlow";
import { LeaveNotice } from "./LeaveNotice";
import { ResearchProgress } from "./ResearchProgress";
import { ResearchWaiting } from "./ResearchWaiting";

const STATUS: Record<WorkspacePhase, { label: string; tone: Tone }> = {
  rules: { label: "Draft", tone: "warning" },
  researching: { label: "Researching", tone: "info" },
  ready: { label: "Results ready", tone: "positive" },
};

type ModelWorkspaceProps = {
  id: string;
  research?: {
    startedAt: string;
    readyAt?: string;
    mode?: "timed" | "waiting";
    runner?: "sandworm" | "agent";
    error?: string;
    progress?: AgentStep[];
  };
  real: boolean;
  // Whether the page has been given what the research found. After a real run finishes the page is asked for again, and this is false until
  // that answer is here, so the report shown is never the stand-in's.
  hasResult: boolean;
  stage?: WorkspacePhase;
  agents: Record<WorkspacePhase, ReactNode>;
  breadcrumb: ReactNode;
  // Said under the name, for a strategy that is a revision of another
  notice?: ReactNode;
  name: string;
  brief: string;
  // Where the rules are set, before they are confirmed
  rules: ReactNode;
  // What takes its place once they are
  confirmedRules: ReactNode;
  // Whether the rules have a budget, which the research can't go without. Nothing is set for the person, so it is theirs to add.
  hasBudget?: boolean;
  // Whether there is any stock to research. None is added that the idea did not ask for.
  hasStocks?: boolean;
  plan: string;
  verdict: ReactNode;
  report: ReactNode;
  buy: ReactNode;
};

export function ModelWorkspace({
  id,
  real,
  hasResult,
  research: run,
  stage,
  agents,
  breadcrumb,
  notice,
  name,
  brief,
  rules,
  confirmedRules,
  hasBudget = true,
  hasStocks = true,
  plan,
  verdict,
  report,
  buy,
}: ModelWorkspaceProps) {
  const router = useRouter();
  const coverage = useIdeaCoverage(id, real);
  const [phase, setPhase] = useState<WorkspacePhase>(stage ?? "rules");
  // Changing confirmed rules sends the strategy back a step on the server, which the page has to follow
  const [seenStage, setSeenStage] = useState(stage);
  if (stage !== seenStage) {
    setSeenStage(stage);
    setPhase(stage ?? "rules");
  }
  const [confirming, setConfirming] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const shown = useRef(false);
  const research = useRef<HTMLDivElement>(null);
  const reportSection = useRef<HTMLDivElement>(null);

  // The research is done: kept, then shown. If it can't be kept the page stays as it is, and a reload picks the research up again.
  const finish = useCallback(async () => {
    if (real) {
      try {
        const { stage: now } = await finishResearch(id);
        // A real run can't be skipped: it is done when it has reported back
        if (now !== "ready")
          return void toast.message("The research isn't done yet");
        // So the report shown is the one the agent just made, even when this comes straight after confirming
        router.refresh();
      } catch (error) {
        return void toast.error("Couldn't finish the research", {
          description: errorMessage(error),
        });
      }
    }
    setPhase("ready");
  }, [id, real, router]);

  // The rules are confirmed and the agent starts. The page is asked for again so it has what the agent made by the time it is shown.
  const confirm = async () => {
    if (phase !== "rules" || confirming) return;
    setConfirming(true);
    try {
      if (real) {
        await confirmRules(id);
        router.refresh();
        // So the page that watches for finished research starts looking now
        window.dispatchEvent(new Event(RESEARCH_EVENT));
      }
      setPhase("researching");
    } catch (error) {
      toast.error("Couldn't confirm the rules", {
        description: errorMessage(error),
      });
    } finally {
      setConfirming(false);
    }
  };

  // The other way on from the rules: buy what they describe, with nothing researched
  const buyNow = async () => {
    if (phase !== "rules" || confirming) return;
    setConfirming(true);
    try {
      await skipResearch(id);
      // The page comes back as the purchase card, so no phase is moved here
      router.refresh();
    } catch (error) {
      toast.error("Couldn't get it ready to buy", {
        description: errorMessage(error),
      });
    } finally {
      setConfirming(false);
    }
  };

  const skip = async () => {
    if (phase !== "researching" || skipping) return;
    setSkipping(true);
    try {
      await finish();
    } finally {
      setSkipping(false);
    }
  };

  useEffect(() => {
    // Not on the first showing: a page that opens part way along starts at its top
    if (!shown.current) return void (shown.current = true);
    // A real report arrives when it arrives, perhaps long after, so the page isn't moved under whoever is reading it
    const target =
      phase === "researching"
        ? research.current
        : phase === "ready" && !real
          ? reportSection.current
          : null;
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [phase, real]);

  // A real report is shown once the page has what the research found, never the stand-in's before that
  const isReportShown = phase === "ready" && (!real || hasResult);

  return (
    <DraftFlowProvider value={{ skip, busy: skipping }}>
      <FlowLayout aside={<Fragment key={phase}>{agents[phase]}</Fragment>}>
        <div className="flex flex-col gap-6">
          {breadcrumb}

          <DraftHeader
            id={id}
            name={name}
            brief={brief}
            isReal={real}
            phase={phase}
            status={STATUS[phase]}
            confirm={{
              label: "Continue to research",
              onConfirm: confirm,
              isBusy: confirming,
              isBlocked: !hasStocks || !hasBudget,
            }}
            actions={isReportShown && buy}
          />

          {notice}

          {phase === "rules" && (
            <CoverageNotice coverage={coverage} brief={brief} />
          )}

          {/* Research asked for before the rules are confirmed is read first, then the rules */}
          {phase === "rules" && real && <StrategyNotebook strategyId={id} />}

          {/* While the research runs, what it finds takes this place and the rules move under it */}
          <section
            aria-label="Rules"
            className={cn(
              "flex flex-col gap-3",
              phase === "researching" && "order-last"
            )}
          >
            {phase === "rules" ? (
              <>
                <div className="flex min-h-9 items-center gap-3">
                  <h2 className="text-lg font-medium">Rules</h2>
                  {/* Only what stands in the way of confirming */}
                  <span className="text-ink-400 text-sm">
                    {!hasStocks
                      ? "Say what to invest in first."
                      : !hasBudget && "Set a budget to go on."}
                  </span>
                  {/* Research is optional, so there is a way past it that isn't one of the header's buttons */}
                  {real && (
                    <button
                      type="button"
                      onClick={buyNow}
                      disabled={confirming || !hasStocks || !hasBudget}
                      className="text-ink-400 hover:text-ink-100 ml-auto text-sm underline underline-offset-4 disabled:opacity-50"
                    >
                      Buy without research
                    </button>
                  )}
                </div>
                {rules}
              </>
            ) : (
              confirmedRules
            )}
          </section>

          {phase !== "rules" && (
            <div
              ref={research}
              className="animate-fade-up flex scroll-mt-[calc(var(--shell-top)+1rem)] flex-col gap-4"
            >
              {real && (
                <StrategyNotebook
                  strategyId={id}
                  isResearching={phase === "researching"}
                />
              )}
              <CoverageStrip coverage={coverage} />
              {real && run?.mode === "waiting" ? (
                <ResearchWaiting
                  id={id}
                  running={phase === "researching"}
                  runner={run.runner}
                  failure={run.error}
                  progress={run.progress}
                  startedAt={run.startedAt}
                  onDone={finish}
                />
              ) : (
                <ResearchProgress
                  running={phase === "researching"}
                  startedAt={run?.startedAt}
                  readyAt={run?.readyAt}
                  onDone={finish}
                />
              )}
              {phase === "researching" && real && <LeaveNotice />}
            </div>
          )}

          {isReportShown && (
            <div
              ref={reportSection}
              className="animate-fade-up flex scroll-mt-[calc(var(--shell-top)+1rem)] flex-col gap-4"
            >
              <div className="border-border-secondary bg-block-surface/95 dark:border-border-tertiary z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-sm backdrop-blur-md md:sticky md:top-[calc(var(--shell-top)+0.5rem)]">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <p className="text-[15px] leading-[22px] font-medium">
                    {plan}
                  </p>
                  <span>{verdict}</span>
                </div>
                <div className="flex flex-none gap-2">{buy}</div>
              </div>
              <CoverageStrip coverage={coverage} />
              {report}
            </div>
          )}
        </div>
      </FlowLayout>
    </DraftFlowProvider>
  );
}
