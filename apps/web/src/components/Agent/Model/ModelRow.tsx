"use client";

import { useState } from "react";
import { PiInfo } from "react-icons/pi";

import type { NormalizedModel } from "@/lib/agent/model";
import { cn } from "@/lib/utils";

import { ProviderIcon } from "./ProviderIcon";
import { RECOMMENDED_MODELS } from "./providers";

const CAPABILITY_STYLES = {
  free: {
    label: "Free",
    className: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
  },
  vision: {
    label: "Vision",
    className: "text-sky-400 bg-sky-400/10 border-sky-400/20",
  },
  video: {
    label: "Video",
    className: "text-violet-400 bg-violet-400/10 border-violet-400/20",
  },
  tools: {
    label: "Tools",
    className: "text-amber-400 bg-amber-400/10 border-amber-400/20",
  },
  reasoning: {
    label: "Reasoning",
    className: "text-purple-400 bg-purple-400/10 border-purple-400/20",
  },
};

type Capability = keyof typeof CAPABILITY_STYLES;

// OpenRouter does not always flag a reasoning model, so the well-known ones are also found by name
const REASONING_NAME_PATTERN = /r1|thinking|o1|o3|o4|qwq/;

function listCapabilities(model: NormalizedModel): Capability[] {
  const capabilities: Capability[] = [];
  if (model.isFree) capabilities.push("free");
  if (model.inputModalities.includes("image")) capabilities.push("vision");
  if (model.inputModalities.includes("video")) capabilities.push("video");
  if (model.supportsTools) capabilities.push("tools");
  if (model.isReasoning || REASONING_NAME_PATTERN.test(model.id.toLowerCase()))
    capabilities.push("reasoning");
  return capabilities;
}

function formatContext(length: number | null) {
  if (!length) return "—";
  if (length >= 1_000_000) return `${Math.round(length / 1_000_000)}M`;
  if (length >= 1_000) return `${Math.round(length / 1_000)}K`;
  return String(length);
}

// ¢ to ¢¢¢ for what a million input tokens cost; free and unpriced models show nothing
function PriceHint({ model }: { model: NormalizedModel }) {
  const { promptPricePerM, outputPricePerM, isFree } = model;
  if (isFree || !promptPricePerM) return null;

  const title = `$${promptPricePerM.toFixed(3)}/M in · $${(outputPricePerM ?? 0).toFixed(3)}/M out`;
  if (promptPricePerM < 0.5)
    return (
      <PriceSymbol title={title} symbol="¢" className="text-emerald-400/70" />
    );
  if (promptPricePerM < 3)
    return <PriceSymbol title={title} symbol="¢¢" className="text-amber-400" />;
  return <PriceSymbol title={title} symbol="¢¢¢" className="text-rose-400" />;
}

function PriceSymbol({
  title,
  symbol,
  className,
}: {
  title: string;
  symbol: string;
  className: string;
}) {
  return (
    <span
      title={title}
      className={cn("shrink-0 font-mono text-[10px]", className)}
    >
      {symbol}
    </span>
  );
}

type ModelRowProps = {
  model: NormalizedModel;
  isSelected: boolean;
  isFocused: boolean;
  onChoose: () => void;
  rowRef: (element: HTMLButtonElement | null) => void;
};

export function ModelRow({
  model,
  isSelected,
  isFocused,
  onChoose,
  rowRef,
}: ModelRowProps) {
  const [isDescriptionOpen, setIsDescriptionOpen] = useState(false);
  const reason = RECOMMENDED_MODELS[model.id];

  return (
    <div
      className={cn(
        "relative rounded-xl border transition-all duration-100",
        isSelected && "bg-primary/10 border-primary/40",
        !isSelected && isFocused && "border-white/10 bg-white/[0.06]",
        !isSelected &&
          !isFocused &&
          "hover:bg-hover-bg hover:border-hover-border dark:hover:bg-dropdown-hover border-transparent"
      )}
    >
      <div className="flex items-start gap-3 px-3 py-2.5">
        <button
          ref={rowRef}
          type="button"
          onClick={onChoose}
          tabIndex={-1}
          aria-label={model.name}
          aria-pressed={isSelected}
          className="absolute inset-0 outline-none"
        />
        <div className="mt-0.5 shrink-0">
          <ProviderIcon provider={model.provider} size={28} />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                "font-body truncate text-[13px] leading-tight font-medium",
                isSelected ? "text-primary" : "text-ink-100"
              )}
            >
              {model.name}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <PriceHint model={model} />
              <span className="font-body text-ink-400 text-[10px] tabular-nums">
                {formatContext(model.contextLength)} ctx
              </span>
              {model.description && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setIsDescriptionOpen(isOpen => !isOpen)}
                  aria-label={
                    isDescriptionOpen ? "Hide description" : "Show description"
                  }
                  className="relative flex size-5 shrink-0 items-center justify-center rounded transition-colors hover:bg-white/[0.08]"
                >
                  <PiInfo
                    className={cn(
                      "size-3.5",
                      isDescriptionOpen ? "text-primary" : "text-ink-400"
                    )}
                  />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {listCapabilities(model).map(capability => (
              <span
                key={capability}
                className={cn(
                  "font-body rounded border px-1.5 py-0.5 text-[9px] leading-none font-semibold",
                  CAPABILITY_STYLES[capability].className
                )}
              >
                {CAPABILITY_STYLES[capability].label}
              </span>
            ))}
            {reason && (
              <span className="font-body text-ink-400 ml-0.5 truncate text-[10px]">
                — {reason}
              </span>
            )}
          </div>
        </div>
      </div>

      {isDescriptionOpen && (
        <p className="font-body text-ink-400 ml-[44px] px-3 pb-2.5 text-[11px] leading-relaxed">
          {model.description}
        </p>
      )}
    </div>
  );
}
