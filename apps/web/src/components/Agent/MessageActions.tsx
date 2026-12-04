"use client";

import { useState } from "react";
import { PiCheck, PiCopy, PiThumbsDown, PiThumbsUp } from "react-icons/pi";

import { Tooltip } from "@/components/Tooltip/Tooltip";
import { cn } from "@/lib/utils";

import { AddToResearch } from "./AddToResearch";
import { useAgent } from "./AgentContext";

const BUTTON =
  "text-ink-300 hover:text-ink-400 hover:bg-hover-bg flex size-[21px] items-center justify-center rounded-md transition-all duration-150 max-lg:size-9";

type Rating = "up" | "down" | null;

type MessageActionsProps = { text: string; isKept?: boolean };

export function MessageActions({ text, isKept }: MessageActionsProps) {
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
    <div data-block className="flex flex-wrap items-center gap-1">
      {addToResearch && (
        <AddToResearch note={text} onAdd={addToResearch} isKept={isKept} />
      )}
      <Tooltip title={copied ? "Copied" : "Copy"} side="top">
        <button
          type="button"
          aria-label="Copy message"
          onClick={copy}
          className={BUTTON}
        >
          {copied ? <PiCheck size={13} /> : <PiCopy size={13} />}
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
                  (value === "up"
                    ? "bg-[#E6F1FB] text-[#185FA5] hover:text-[#185FA5] dark:bg-[#0C1824] dark:text-[#85B7EB]"
                    : "bg-error/10 text-error hover:text-error")
              )}
            >
              <Icon size={13} />
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
