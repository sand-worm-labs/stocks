"use client";

import { useRouter } from "next/navigation";
import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { StrategyNotebook } from "@/components/Notebook/StrategyNotebook";
import { StockList } from "@/components/Research/StockList";

import { RESEARCH_EVENT } from "@/constants/research";
import {
  BACKTEST_LABEL,
  DRAFT_STATUS,
  STUDIO_SECTION,
} from "@/constants/studio";
import { type Tone } from "@/constants/tone";
import { OPEN_BUY_EVENT } from "@/constants/trade";
import { useIdeaCoverage } from "@/hooks/use-idea-coverage";
import { useResearchThread } from "@/hooks/use-research-thread";
import { formatCount } from "@/lib/format";
import {
  confirmRules,
  finishResearch,
  getErrorMessage,
  skipResearch,
} from "@/lib/strategies/client";

import type { AgentStep } from "@/types/agent";
import type { WorkspacePhase } from "@/types/ui";
import { CoverageNotice, CoverageStrip } from "./CoverageNotice";
import { DraftFlowProvider } from "./DraftFlow";
import { DraftHeader } from "./DraftHeader";
import { NoBacktest } from "./NoBacktest";
import { NotebookLayout, SHOW_STUDIO_EVENT } from "./NotebookLayout";
import { OpenResearchContext } from "./OpenResearchContext";
import { ResearchProgress } from "./ResearchProgress";
import { ResearchWaiting } from "./ResearchWaiting";
import { SourcesPanel } from "./SourcesPanel";
import { StudioTabs } from "./StudioTabs";
import { CoverContext } from "./WorkspaceCover";

const STATUS: Record<WorkspacePhase, { label: string; tone: Tone }> = {
  rules: DRAFT_STATUS,
  researching: { label: "Researching", tone: "info" },
  ready: { label: "Results ready", tone: "positive" },
};

const STOPPED: { label: string; tone: Tone } = {
  label: "Research stopped",
  tone: "warning",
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
  // The strategy's stocks, to research one at a time
  stocks?: string[];
  plan: string;
  verdict: ReactNode;
  // How it would have done on past prices, once that has been worked out
  backtest?: ReactNode;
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
  notice,
  name,
  brief,
  rules,
  confirmedRules,
  hasBudget = true,
  hasStocks = true,
  stocks,
  plan,
  verdict,
  backtest,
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
  const [isStopped, setStopped] = useState(false);
  // Buying without a backtest opens the buy window once the page has the orders it planned
  const isBuyWanted = useRef(false);
  useEffect(() => {
    if (!isBuyWanted.current || stage !== "ready") return;
    isBuyWanted.current = false;
    window.dispatchEvent(new Event(OPEN_BUY_EVENT));
  }, [stage]);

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
          description: getErrorMessage(error),
        });
      }
    }
    setPhase("ready");
  }, [id, real, router]);

  // Asked for by name: the rules are confirmed and the backtest starts. The page is asked for again so it has the result when it is shown.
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
        description: getErrorMessage(error),
      });
    } finally {
      setConfirming(false);
    }
  };

  // The other way on from the rules: buy what they describe, with nothing researched, in the same window as after a backtest
  const handleBuyNow = async () => {
    if (phase !== "rules" || confirming) return;
    setConfirming(true);
    try {
      await skipResearch(id);
      isBuyWanted.current = true;
      // The page comes back ready, with the orders to buy, so no phase is moved here
      router.refresh();
    } catch (error) {
      toast.error("Couldn't get it ready to buy", {
        description: getErrorMessage(error),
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

  // A real report is shown once the page has what the research found, never the stand-in's before that
  const isReportShown = phase === "ready" && (!real || hasResult);

  // The studio opens on what this step is about, and follows the strategy as it moves on. While research runs it is the tiles and
  // what has been made, as the conversation is where to look
  const getStepSection = () => {
    if (phase === "rules") return "rules";
    return isReportShown ? "report" : null;
  };
  const step = getStepSection();
  const [section, setSection] = useState<string | null>(step);
  const [seenStep, setSeenStep] = useState(step);
  if (step !== seenStep) {
    setSeenStep(step);
    setSection(step);
  }

  // Once the person has touched the rules, the agent doesn't turn the studio away from them: only they do
  const isUsingRules = useRef(false);
  const openSection = useCallback((next: string | null) => {
    isUsingRules.current = false;
    setSection(next);
  }, []);
  // Nor away from the chat, where they are reading what it says
  const followAgent = useCallback((panel: "research" | "rules") => {
    if (panel !== "rules" && isUsingRules.current) return;
    setSection(current => (current === "chat" ? current : panel));
  }, []);
  const holdRules = () => {
    isUsingRules.current = true;
  };

  const showResearch = useCallback(() => {
    openSection("research");
    window.dispatchEvent(new Event(SHOW_STUDIO_EVENT));
  }, [openSection]);

  // What the research has left behind, for the studio's list
  const { sources, link } = useResearchThread(
    real ? id : undefined,
    phase === "researching"
  );
  const pageCount = new Set(sources.map(({ url }) => url)).size;
  const hasResearch = Boolean(link) || pageCount > 0;
  const documentId = link?.documentId;
  const researchInStudio = useMemo(
    () => ({ open: showResearch, follow: followAgent, documentId }),
    [showResearch, followAgent, documentId]
  );

  // Where the run has got to is said over the conversation, and is there whatever the studio shows, so it is always being watched
  const progress =
    phase === "rules" ? null : real && run?.mode === "waiting" ? (
      <ResearchWaiting
        id={id}
        running={phase === "researching"}
        runner={run.runner}
        failure={run.error}
        progress={run.progress}
        startedAt={run.startedAt}
        onDone={finish}
        onStopped={setStopped}
      />
    ) : (
      <ResearchProgress
        running={phase === "researching"}
        startedAt={run?.startedAt}
        readyAt={run?.readyAt}
        onDone={finish}
      />
    );

  const symbols = stocks ?? [];

  const rulesSection = (
    <div
      className="flex flex-col gap-4"
      onPointerDownCapture={holdRules}
      onKeyDownCapture={holdRules}
    >
      {notice}
      {phase === "rules" && (
        <CoverageNotice coverage={coverage} brief={brief} />
      )}
      <section aria-label="Rules" className="flex flex-col gap-3">
        {phase === "rules" ? (
          <>
            {/* Only what stands in the way of confirming or buying */}
            {(!hasStocks || !hasBudget) && (
              <p className="text-ink-400 text-sm">
                {!hasStocks
                  ? "Say what to invest in first."
                  : "Set a budget to go on."}
              </p>
            )}
            {rules}
          </>
        ) : (
          confirmedRules
        )}
      </section>
    </div>
  );

  const nothingYet = (
    <p className="text-ink-400 py-10 text-center text-sm">
      Nothing researched yet. Ask in the chat.
    </p>
  );
  const researchSection = real ? (
    <div className="flex flex-col gap-4">
      <StrategyNotebook
        strategyId={id}
        isResearching={phase === "researching"}
        // An outside agent writes only when asked, so nothing is promised as coming from it
        isWriting={
          phase === "researching" && !isStopped && run?.runner !== "agent"
        }
        empty={nothingYet}
      />
      <CoverageStrip coverage={coverage} />
    </div>
  ) : (
    nothingYet
  );

  const reportSection = (
    <div className="animate-fade-up flex flex-col gap-4">
      {/* Buying is the title bar's one button, so it isn't repeated here */}
      <div className="bg-hover-bg flex flex-col gap-1.5 rounded-2xl px-4 py-3 dark:bg-white/5">
        <p className="text-[15px] leading-[22px] font-medium">{plan}</p>
        <span>{verdict}</span>
      </div>
      <CoverageStrip coverage={coverage} />
      {report}
    </div>
  );

  return (
    <DraftFlowProvider value={{ skip, busy: skipping }}>
      <NotebookLayout
        title={
          <DraftHeader
            id={id}
            name={name}
            isReal={real}
            phase={phase}
            status={
              phase === "researching" && isStopped ? STOPPED : STATUS[phase]
            }
            confirm={{
              label: BACKTEST_LABEL,
              onConfirm: confirm,
              isBusy: confirming,
              isBlocked: !hasStocks || !hasBudget,
            }}
            // A backtest is optional, so trading is always beside it
            trade={
              real
                ? {
                    onTrade: () => void handleBuyNow(),
                    isBusy: confirming,
                    isBlocked: !hasStocks || !hasBudget,
                  }
                : undefined
            }
            // Ready to trade with or without a backtest, and bought through the same window either way
            actions={phase === "ready" && (isReportShown || real) && buy}
          />
        }
        chat={
          <div className="flex h-full min-h-0 flex-col">
            {progress && (
              <div className="max-h-[35%] flex-none overflow-y-auto p-2 pb-0 empty:hidden">
                {progress}
              </div>
            )}
            <div className="min-h-0 flex-1">
              <CoverContext
                value={{ title: name, summary: brief, stocks: symbols }}
              >
                <OpenResearchContext value={researchInStudio}>
                  <Fragment key={phase}>{agents[phase]}</Fragment>
                </OpenResearchContext>
              </CoverContext>
            </div>
          </div>
        }
        studio={
          <StudioTabs
            current={section}
            onChange={openSection}
            sections={[
              {
                ...STUDIO_SECTION.rules,
                content: rulesSection,
              },
              {
                ...STUDIO_SECTION.research,
                made: hasResearch
                  ? {
                      title: "Research notebook",
                      detail: formatCount(pageCount, "source"),
                    }
                  : undefined,
                content: researchSection,
              },
              {
                ...STUDIO_SECTION.backtest,
                made:
                  isReportShown && backtest
                    ? { title: "Backtest", detail: "On past prices" }
                    : undefined,
                content:
                  isReportShown && backtest ? (
                    backtest
                  ) : (
                    <NoBacktest phase={phase} isStopped={isStopped} />
                  ),
              },
              {
                ...STUDIO_SECTION.report,
                isLocked: !isReportShown,
                made: isReportShown
                  ? { title: "Report", detail: "Results ready" }
                  : undefined,
                content: isReportShown ? reportSection : null,
              },
              {
                ...STUDIO_SECTION.stocks,
                made: symbols.length
                  ? {
                      title: STUDIO_SECTION.stocks.label,
                      detail: formatCount(symbols.length, "stock"),
                    }
                  : undefined,
                content: symbols.length ? (
                  <StockList symbols={symbols} />
                ) : (
                  <p className="text-ink-400 py-10 text-center text-sm">
                    No stocks yet. Say what to invest in.
                  </p>
                ),
              },
              {
                ...STUDIO_SECTION.sources,
                made: pageCount
                  ? {
                      title: STUDIO_SECTION.sources.label,
                      detail: formatCount(pageCount, "web page"),
                    }
                  : undefined,
                content: (
                  <SourcesPanel
                    strategyId={real ? id : undefined}
                    isResearching={phase === "researching"}
                  />
                ),
              },
            ]}
          />
        }
      />
    </DraftFlowProvider>
  );
}
