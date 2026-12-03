"use client";

import { useEffect, useRef, useState } from "react";
import { PiCheckCircle, PiCircleNotch } from "react-icons/pi";

import { Card } from "@/components/ui/card";
import { useNow } from "@/hooks/use-now";

// How long the stand-in's run takes when the server has not said when it ends
const STAND_IN_MS = 7000;

const TICK_MS = 400;

type ResearchProgressProps = {
  running: boolean;
  // When the run began and when it is due to end, as the server has them. With these, leaving and coming back shows where it really is
  // rather than starting over.
  startedAt?: string;
  readyAt?: string;
  onDone: () => void | Promise<void>;
};

// A run with a known end. It says only that work is going on: what is done is in the research itself, not in a list made up beforehand.
export function ResearchProgress({
  running,
  startedAt,
  readyAt,
  onDone,
}: ResearchProgressProps) {
  const [end] = useState(() =>
    startedAt && readyAt ? Date.parse(readyAt) : Date.now() + STAND_IN_MS
  );
  const now = useNow(TICK_MS, running);
  const called = useRef(false);
  const isOver = running && now !== undefined && now >= end;

  useEffect(() => {
    if (!isOver || called.current) return;
    called.current = true;
    void onDone();
  }, [isOver, onDone]);

  const isFinished = !running || isOver;

  return (
    <Card className="flex items-center gap-3 p-5 md:p-6">
      {isFinished ? (
        <PiCheckCircle size={20} className="text-mark flex-none" />
      ) : (
        <PiCircleNotch
          size={20}
          className="text-ink-400 flex-none animate-spin"
        />
      )}
      <h2 className="text-lg font-medium">
        {isFinished ? "Research done" : "Researching…"}
      </h2>
    </Card>
  );
}
