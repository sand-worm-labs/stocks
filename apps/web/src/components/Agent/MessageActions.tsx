"use client";

import { useState } from "react";
import { PiCheck, PiCopy, PiThumbsDown, PiThumbsUp } from "react-icons/pi";

import { Tooltip } from "@/components/Tooltip/Tooltip";
import { cn } from "@/lib/utils";

import { AddToResearch } from "./AddToResearch";
import { useAgent } from "./AgentContext";

const BUTTON =
  "text-ink-400 hover:text-ink-100 hover:bg-hover-bg flex size-8 items-center justify-center rounded-full transition-colors max-lg:size-9";

type Rating = "up" | "down" | null;

export function MessageActions({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [rating, setRating] = useState<Rating>(null);
  const { addToResearch } = useAgent();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Copying needs a secure page; without one there is nothing to show
    }
  };

  const rate = (value: "up" | "down") =>
    setRating(current => (current === value ? null : value));

  return (
    <div data-block className="-mt-1 -ml-2 flex flex-wrap items-center gap-0.5">
      <Tooltip title={copied ? "Copied" : "Copy"} side="top">
        <button
          type="button"
          aria-label="Copy message"
          onClick={copy}
          className={BUTTON}
        >
          {copied ? <PiCheck size={15} /> : <PiCopy size={15} />}
        </button>
      </Tooltip>
      {(["up", "down"] as const).map(value => {
        const Icon = value === "up" ? PiThumbsUp : PiThumbsDown;
        return (
          <Tooltip
            key={value}
            title={value === "up" ? "Helpful" : "Not helpful"}
            side="top"
          >
            <button
              type="button"
              aria-label={value === "up" ? "Helpful" : "Not helpful"}
              aria-pressed={rating === value}
              onClick={() => rate(value)}
              className={cn(
                BUTTON,
                rating === value &&
                  "text-primary bg-primary/10 hover:text-primary"
              )}
            >
              <Icon size={15} />
            </button>
          </Tooltip>
        );
      })}
      {addToResearch && <AddToResearch note={text} onAdd={addToResearch} />}
    </div>
  );
}
