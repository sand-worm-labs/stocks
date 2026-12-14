"use client";

import { useEffect, useRef, useState } from "react";
import { PiRobot, PiWarningCircle } from "react-icons/pi";

import { RotatingGradientRing } from "@/components/Agent/RotatingGradientRing";
import { buttonVariants } from "@/components/Button/Button";
import { FullResearchButton } from "@/components/Report/FullResearchButton";
import { useNow } from "@/hooks/use-now";
import { hasEarlierResult } from "@/lib/backtest/earlier";
import {
  finishResearch,
  getErrorMessage,
  keepEarlierResult,
  listBacktests,
  retryResearch,
} from "@/lib/strategies/client";
import { cn } from "@/lib/utils";
import type { AgentStep } from "@/types/agent";

import { ResearchSteps } from "./ResearchSteps";

const POLL_MS = 4000;
type ResearchWaitingProps = {
  id: string;
  running: boolean;
  // Who is doing the research, so the card says what is really being waited for. Sandworm unless it is an agent from outside.
  runner?: "sandworm" | "agent";
  // What went wrong, if the run has already failed when the page opens
  failure?: string;
  // Where the run has got to when the page opens; it is read again each time the server is asked
  progress?: AgentStep[];
  // When the run began, for the time it has taken so far
  startedAt?: string;
  onDone: () => void | Promise<void>;
  // Told when the run stops with an error, and again when it is tried anew
  onStopped?: (isStopped: boolean) => void;
};

const TICK_MS = 1000;

const formatElapsed = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return seconds < 60
    ? `${seconds}s`
    : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
};

// What the card says, for who is doing the research and where it has got to. It never says "Sandworm is researching" of research that an
// agent is to do.
function describeWaiting({
  runner,
  error,
}: {
  runner: "sandworm" | "agent";
  error?: string;
}) {
  // The title already says it stopped, so the reason doesn't say it again
  if (error)
    return {
      title: "The research stopped",
      text: error.replace(/^The research stopped: /, ""),
    };
  if (runner === "agent") {
    return {
      title: "Waiting for your agent",
      text: "An agent, such as Claude, does this research through the Stocks MCP and hands it back here. Ask it: “Do the research for my waiting strategies”. Nothing runs in Sandworm until it does.",
    };
  }
  return {
    title: "Sandworm is researching",
    text: "Testing this strategy on real prices, in your Sandworm notebook.",
  };
}

// Research done by Sandworm (or an agent on it) has no clock to follow: it ends when it reports back. So the server is asked now and then,
// and the page moves on the moment the answer is that the strategy is ready.
export function ResearchWaiting({
  id,
  running,
  runner = "sandworm",
  failure,
  progress,
  startedAt,
  onDone,
  onStopped,
}: ResearchWaitingProps) {
  const [error, setError] = useState(failure);
  const [steps, setSteps] = useState(progress ?? []);
  const called = useRef(false);
  const [retrying, setRetrying] = useState(false);
  // Whether a run that stopped has an earlier result to go back to
  const [canKeepEarlier, setCanKeepEarlier] = useState(false);
  const [isKeeping, setIsKeeping] = useState(false);

  useEffect(() => {
    if (!error || runner !== "sandworm") return;
    listBacktests(id)
      .then(({ backtests }) => setCanKeepEarlier(hasEarlierResult(backtests)))
      // Trying again is still offered without it
      .catch(() => undefined);
  }, [id, error, runner]);

  const keepEarlier = async () => {
    setIsKeeping(true);
    try {
      await keepEarlierResult(id);
      setError(undefined);
      await onDone();
    } catch (problem) {
      setError(getErrorMessage(problem));
    } finally {
      setIsKeeping(false);
    }
  };

  // Starts the run again from the beginning, and goes back to watching it
  const retry = async () => {
    setRetrying(true);
    try {
      await retryResearch(id);
      setError(undefined);
      setSteps([]);
    } catch (problem) {
      setError(getErrorMessage(problem));
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    onStopped?.(Boolean(error));
  }, [error, onStopped]);

  useEffect(() => {
    if (!running || error) return;
    const timer = setInterval(async () => {
      try {
        const answer = await finishResearch(id);
        if (answer.progress) setSteps(answer.progress);
        if (answer.error) return setError(answer.error);
        if (answer.stage !== "ready" || called.current) return;
        called.current = true;
        await onDone();
      } catch (problem) {
        setError(getErrorMessage(problem));
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [id, running, error, onDone]);

  const isFinished = !running && !error;
  const { title, text } = describeWaiting({ runner, error });
  const isWatching = running && !error && steps.length > 0;
  // Only what is happening now and the notebook it is happening in: the notebook is the record of the research
  const current = steps.find(({ state }) => state === "running");
  const notebookUrl = steps.find(({ url }) => url)?.url;
  const now = useNow(TICK_MS, isWatching && Boolean(startedAt));
  const took =
    now !== undefined && startedAt
      ? formatElapsed(now - Date.parse(startedAt))
      : undefined;

  // Finished research is said by the status beside the name and shown in the studio, so the chat keeps the room
  if (isFinished) return null;

  const canRetry = Boolean(error) && runner === "sandworm";

  const isWorking = running && !error && runner === "sandworm";

  return (
    <div className="bg-hover-bg flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-3.5 py-2.5 dark:bg-white/5">
      {isWorking ? (
        <RotatingGradientRing size={22} />
      ) : error ? (
        <PiWarningCircle
          size={18}
          className="flex-none text-amber-600 dark:text-amber-400"
        />
      ) : (
        <PiRobot size={18} className="text-ink-400 flex-none" />
      )}
      <div className="relative flex min-w-48 flex-1 flex-col">
        <h2 className="text-xs font-medium">{title}</h2>
        {/* A long reason is cut to one line; pointing at it shows the rest */}
        <p
          title={error ? text : undefined}
          className={cn(
            "text-ink-400 text-xs leading-5 [overflow-wrap:anywhere]",
            error && "line-clamp-1"
          )}
        >
          {text}
        </p>
        {isWatching && (
          <p className="text-ink-400 text-xs tabular-nums">
            {current?.note ?? current?.label}
            {took && ` · ${took}`}
          </p>
        )}
      </div>
      {notebookUrl && (
        <div className="relative w-full">
          <FullResearchButton notebook={{ url: notebookUrl }} />
        </div>
      )}
      {canRetry && (
        <button
          type="button"
          onClick={retry}
          disabled={retrying}
          className={buttonVariants({
            intent: "outline",
            size: "compact",
            className: "flex-none px-3 py-1 text-xs",
          })}
        >
          {retrying ? "Starting…" : "Try again"}
        </button>
      )}
      {canRetry && canKeepEarlier && (
        <button
          type="button"
          onClick={keepEarlier}
          disabled={isKeeping}
          className={buttonVariants({
            intent: "outline",
            size: "compact",
            className: "flex-none px-3 py-1 text-xs",
          })}
        >
          Keep the earlier result
        </button>
      )}
      {isWorking && steps.length > 0 && (
        <div className="relative w-full">
          <ResearchSteps steps={steps} />
        </div>
      )}
    </div>
  );
}
