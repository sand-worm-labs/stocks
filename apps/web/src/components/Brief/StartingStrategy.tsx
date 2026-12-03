"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { buttonVariants } from "@/components/Button/Button";

import { BriefOrb } from "./BriefOrb";
import { useStartStrategy } from "./useStartStrategy";

type StartingStrategyProps = {
  title: string;
  brief: string;
  starterId: string;
};

// What a starter leads to: the strategy is made from its idea right away and its chat opens, so there is no box to fill in first. If it
// can't be made, the person can try again or open the idea to change it. (The hook shows what went wrong.)
export function StartingStrategy({
  title,
  brief,
  starterId,
}: StartingStrategyProps) {
  const { start, busy } = useStartStrategy();
  const [hasTried, setHasTried] = useState(false);

  useEffect(() => {
    void start(brief).then(() => setHasTried(true));
  }, [start, brief]);

  const failed = hasTried && !busy;

  return (
    <div
      className="flex flex-col items-center gap-6 py-16 text-center"
      aria-live="polite"
    >
      <BriefOrb />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-medium md:text-[32px] md:leading-10">
          {failed ? "That didn't start" : "Setting up your strategy"}
        </h1>
        <p className="text-ink-400 text-sm">
          {failed
            ? `“${title}” couldn't be made just now.`
            : `“${title}”, then its chat opens.`}
        </p>
      </div>
      {failed && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void start(brief)}
            className={buttonVariants({
              intent: "dark",
              size: "compact",
              className: "rounded-xl px-4",
            })}
          >
            Try again
          </button>
          <Link
            href={`/strategies/new/brief?starter=${encodeURIComponent(starterId)}`}
            className={buttonVariants({
              intent: "outline",
              size: "compact",
              className: "rounded-xl px-4",
            })}
          >
            Edit the idea
          </Link>
        </div>
      )}
    </div>
  );
}
