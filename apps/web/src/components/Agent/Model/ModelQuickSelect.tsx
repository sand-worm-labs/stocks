"use client";

import { useEffect, useRef, useState } from "react";
import { PiArrowRightLight, PiCaretDown } from "react-icons/pi";

import { SparkleAI } from "@/components/ui/sparkle-ai";
import { AUTO_MODEL_ID, type NormalizedModel } from "@/lib/agent/model";
import { cn } from "@/lib/utils";

import { ProviderIcon } from "./ProviderIcon";
import { QUICK_MODEL_IDS } from "./providers";
import { MAX_RECENT, readRecentModelIds, rememberModelId } from "./recent";

const PILL_CLASSNAME =
  "flex items-center gap-1.5 rounded-full border border-border bg-white px-2.5 py-1 transition-colors duration-100 hover:border-primary hover:bg-hover-bg dark:border-base-710 dark:bg-transparent dark:hover:bg-base-710";

// OpenRouter names a model "Provider: Name"; the provider is already shown beside it
const withoutProvider = (name: string) => name.replace(/^[^:]+:\s*/, "");

// The models the person used last, then the usual ones, up to the most the menu has room for
function pickQuickModels(
  models: NormalizedModel[],
  recentIds: string[],
  selectedId: string
) {
  const ids = [...new Set([...recentIds, ...QUICK_MODEL_IDS])].filter(
    id => id !== selectedId
  );
  const found = ids.map(id => models.find(model => model.id === id));
  return found.filter(model => !!model).slice(0, MAX_RECENT);
}

type ModelQuickSelectProps = {
  models: NormalizedModel[];
  selectedModelId: string;
  onSelect: (modelId: string) => void;
  onBrowseAll: () => void;
};

// A small chat picker: the current model, a few quick choices, and a way into the whole list
export function ModelQuickSelect({
  models,
  selectedModelId,
  onSelect,
  onBrowseAll,
}: ModelQuickSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  // Only the open menu shows them, and the server never draws that, so reading the browser here can't disagree with it
  const [recentIds, setRecentIds] = useState(readRecentModelIds);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      )
        setIsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) =>
      event.key === "Escape" && setIsOpen(false);
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  const selected = models.find(model => model.id === selectedModelId);
  const isAuto = selectedModelId === AUTO_MODEL_ID || !selected;

  function choose(id: string) {
    onSelect(id);
    if (id !== AUTO_MODEL_ID) setRecentIds(rememberModelId(id));
  }

  function handleBrowseAll() {
    setIsOpen(false);
    onBrowseAll();
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(wasOpen => !wasOpen)}
        className={cn(
          "bg-base-200 text-ink-100 dark:bg-base-720 dark:text-ink-200 flex h-fit items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium transition-all duration-200",
          isOpen ? "border-primary" : "border-hover-border dark:border-base-710"
        )}
      >
        <span className="max-w-[120px] truncate">
          {isAuto ? "Auto" : withoutProvider(selected.name)}
        </span>
        <PiCaretDown
          className={cn(
            "size-3 shrink-0 opacity-60 transition-transform duration-150",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen && (
        <div className="bg-base-100 dark:bg-dropdown-bg border-border-tertiary absolute right-0 bottom-full z-50 mb-2 w-[300px] overflow-hidden rounded-2xl border pb-1.5 shadow-[0px_1.5px_13px_3px_#526A9F1F]">
          <div className="bg-sidebar-hover dark:bg-base-720 mx-1.5 mt-1.5 mb-2 flex items-center gap-3 rounded-xl px-3 py-1.5">
            {isAuto ? (
              <SparkleAI size={26} />
            ) : (
              <ProviderIcon provider={selected.provider} size={30} />
            )}
            <div className="font-body min-w-0 text-[12.5px] leading-tight font-medium">
              <div className="text-ink-100 truncate">
                {isAuto ? "Auto" : withoutProvider(selected.name)}
              </div>
              <div className="text-ink-400 truncate">
                {isAuto ? "OpenRouter" : selected.provider}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 px-3 pb-1.5">
            {!isAuto && (
              <button
                type="button"
                onClick={() => choose(AUTO_MODEL_ID)}
                className={PILL_CLASSNAME}
              >
                <SparkleAI size={14} />
                <span className="font-body text-ink-100 text-[13px] font-medium">
                  Auto
                </span>
              </button>
            )}
            {pickQuickModels(models, recentIds, selectedModelId).map(model => (
              <button
                key={model.id}
                type="button"
                onClick={() => choose(model.id)}
                className={PILL_CLASSNAME}
              >
                <ProviderIcon provider={model.provider} size={15} />
                <span className="font-body text-ink-100 max-w-[110px] truncate text-[13px] font-medium">
                  {withoutProvider(model.name)}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleBrowseAll}
            className="group hover:bg-primary/15 mt-0.5 flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors duration-100"
          >
            <span className="font-body text-ink-400 group-hover:text-ink-200 text-[12px] transition-colors">
              Browse all models
            </span>
            <PiArrowRightLight className="text-ink-400" />
          </button>
        </div>
      )}
    </div>
  );
}
