"use client";

import type { KeyboardEvent } from "react";
import { useMemo, useRef, useState } from "react";
import { PiX } from "react-icons/pi";

import { AIChatIcon } from "@/components/Agent/AIChatIcon";
import { buttonVariants } from "@/components/Button/Button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { SearchField } from "@/components/ui/search-field";
import type { NormalizedModel } from "@/lib/agent/model";
import { cn } from "@/lib/utils";
import { filterPillClassName } from "@/styles/interactive";

import { Empty, ModelList } from "./ModelList";
import { ProviderIcon } from "./ProviderIcon";
import { RECOMMENDED_MODELS } from "./providers";

const ALL_PROVIDERS = "all";

type ModelPickerModalProps = {
  isOpen: boolean;
  onClose: () => void;
  models: NormalizedModel[];
  isLoading: boolean;
  error: Error | null;
  selectedModelId: string;
  onSelect: (modelId: string) => void;
};

export function ModelPickerModal({
  isOpen,
  onClose,
  ...picker
}: ModelPickerModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={isNowOpen => !isNowOpen && onClose()}>
      {/* The picker mounts when the dialog opens, so every opening starts with a fresh search and selection */}
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[80vh] max-w-[620px] gap-0 overflow-hidden p-0 sm:p-0"
      >
        <ModelPicker {...picker} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function ModelPicker({
  models,
  isLoading,
  error,
  selectedModelId,
  onSelect,
  onClose,
}: Omit<ModelPickerModalProps, "isOpen">) {
  const [search, setSearch] = useState("");
  const [provider, setProvider] = useState(ALL_PROVIDERS);
  const [isShowingAll, setIsShowingAll] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(selectedModelId);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const rows = useRef(new Map<number, HTMLButtonElement>());

  const providers = useMemo(
    () => [...new Set(models.map(model => model.provider))].sort(),
    [models]
  );

  const matches = useMemo(() => {
    const query = search.toLowerCase().trim();
    return models.filter(model => {
      if (!model.outputModalities.includes("text")) return false;
      if (provider !== ALL_PROVIDERS && model.provider !== provider)
        return false;
      return (
        !query ||
        model.name.toLowerCase().includes(query) ||
        model.id.toLowerCase().includes(query)
      );
    });
  }, [models, search, provider]);

  const isSearching = search.length > 0 || provider !== ALL_PROVIDERS;
  const recommended = matches.filter(model => model.id in RECOMMENDED_MODELS);
  const rest = matches.filter(model => !(model.id in RECOMMENDED_MODELS));
  // The one list the arrow keys walk, in the order it is drawn
  const walkable = isSearching
    ? matches
    : isShowingAll
      ? [...recommended, ...rest]
      : recommended;
  const pendingModel = models.find(model => model.id === pendingId);
  const hasChanged = !!pendingId && pendingId !== selectedModelId;

  function confirm(id: string) {
    onSelect(id);
    onClose();
  }

  function focusRow(index: number) {
    const next = Math.max(0, Math.min(index, walkable.length - 1));
    setFocusedIndex(next);
    rows.current
      .get(next)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function registerRow(index: number, element: HTMLButtonElement | null) {
    if (element) rows.current.set(index, element);
    else rows.current.delete(index);
  }

  function chooseProvider(next: string) {
    setProvider(next);
    setFocusedIndex(0);
  }

  // Tab walks the provider pills instead of the page, so the list can be narrowed without leaving the keyboard
  function stepProvider(step: number) {
    const choices = [ALL_PROVIDERS, ...providers];
    const next =
      choices[
        (choices.indexOf(provider) + step + choices.length) % choices.length
      ];
    chooseProvider(next ?? ALL_PROVIDERS);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      return focusRow(focusedIndex + 1);
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      return focusRow(focusedIndex - 1);
    }
    if (event.key === "Tab") {
      event.preventDefault();
      return stepProvider(event.shiftKey ? -1 : 1);
    }
    // Enter on a button presses that button
    if (event.key !== "Enter" || event.target instanceof HTMLButtonElement)
      return;

    event.preventDefault();
    const focused = walkable[focusedIndex];
    if (!focused) return;
    if (pendingId === focused.id) return confirm(focused.id);
    setPendingId(focused.id);
  }

  return (
    <div onKeyDown={handleKeyDown} className="flex min-h-0 flex-1 flex-col">
      <div className="border-border-secondary flex shrink-0 items-center justify-between border-b px-5 py-4">
        <div className="flex items-center gap-3">
          <AIChatIcon />
          <DialogTitle className="text-[15px] font-semibold">
            Select Model
          </DialogTitle>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-body text-ink-400 hidden text-[10px] select-none sm:block">
            ↑↓ navigate · Enter select · Tab filter · Esc close
          </span>
          <DialogClose
            aria-label="Close"
            className="text-ink-400 hover:text-ink-100 rounded p-1 hover:bg-white/[0.06]"
          >
            <PiX size={14} aria-hidden="true" />
          </DialogClose>
        </div>
      </div>

      <div className="shrink-0 px-4 pt-3">
        <SearchField
          autoFocus
          label="Search models"
          placeholder="Search models…"
          value={search}
          onChange={next => {
            setSearch(next);
            setFocusedIndex(0);
          }}
        />
      </div>

      <div className="flex shrink-0 gap-1.5 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
        {[ALL_PROVIDERS, ...providers].map(name => (
          <button
            key={name}
            type="button"
            tabIndex={-1}
            onClick={() => chooseProvider(name)}
            className={cn(
              filterPillClassName(name === provider),
              "px-2.5 text-[11px]"
            )}
          >
            {name !== ALL_PROVIDERS && (
              <ProviderIcon provider={name} size={13} />
            )}
            {name === ALL_PROVIDERS
              ? "All"
              : name.charAt(0).toUpperCase() + name.slice(1)}
          </button>
        ))}
      </div>

      <div className="font-body text-ink-400 flex shrink-0 justify-between px-4 pb-1 text-[10px] tracking-widest uppercase">
        <span>Model</span>
        <span>Context</span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {isLoading && <Empty>Loading models…</Empty>}
        {error && <Empty isError>Failed to load models</Empty>}
        {!isLoading && !error && (
          <ModelList
            isSearching={isSearching}
            matches={matches}
            recommended={recommended}
            rest={rest}
            isShowingAll={isShowingAll}
            onShowAll={() => setIsShowingAll(true)}
            pendingId={pendingId}
            focusedIndex={focusedIndex}
            onChoose={(model, index) => {
              setPendingId(model.id);
              setFocusedIndex(index);
            }}
            registerRow={registerRow}
          />
        )}
      </div>

      <div className="border-border-tertiary flex shrink-0 items-center justify-between gap-3 border-t px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {pendingModel && (
            <ProviderIcon provider={pendingModel.provider} size={22} />
          )}
          <div className="flex min-w-0 flex-col">
            <span className="font-body text-ink-400 text-[11px]">
              {pendingModel ? "Selected" : "None selected"}
            </span>
            {pendingModel && (
              <span className="font-body text-primary max-w-[200px] truncate text-[12px] font-medium">
                {pendingModel.name}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <DialogClose className="font-body text-ink-400 hover:text-ink-200 rounded-lg px-4 py-2 text-[13px] font-medium transition-colors hover:bg-white/[0.06]">
            Cancel
          </DialogClose>
          <button
            type="button"
            disabled={!hasChanged}
            onClick={() => pendingId && confirm(pendingId)}
            className={cn(
              buttonVariants({ intent: "create", size: "compact" }),
              "disabled:bg-disabled disabled:cursor-not-allowed"
            )}
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}
