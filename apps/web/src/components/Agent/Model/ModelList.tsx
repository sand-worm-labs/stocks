"use client";

import type { NormalizedModel } from "@/lib/agent/model";

import { ModelRow } from "./ModelRow";

type ModelListProps = {
  isSearching: boolean;
  matches: NormalizedModel[];
  recommended: NormalizedModel[];
  rest: NormalizedModel[];
  isShowingAll: boolean;
  onShowAll: () => void;
  pendingId: string | null;
  focusedIndex: number;
  onChoose: (model: NormalizedModel, index: number) => void;
  registerRow: (index: number, element: HTMLButtonElement | null) => void;
};

function Heading({ children }: { children: string }) {
  return (
    <div className="mt-1 flex shrink-0 items-center gap-2 px-3 py-2">
      <span className="font-body text-ink-400 text-[10px] font-semibold tracking-widest whitespace-nowrap uppercase">
        {children}
      </span>
      <span className="bg-border-tertiary h-px flex-1" />
    </div>
  );
}

// What the picker shows: every match while searching; otherwise the recommended models, with the rest a click away
export function ModelList(props: ModelListProps) {
  const { isSearching, matches, recommended, rest, isShowingAll, onShowAll } =
    props;

  if (isSearching && matches.length === 0)
    return <Empty>No models match</Empty>;
  if (isSearching) return <Rows {...props} models={matches} offset={0} />;

  return (
    <>
      {recommended.length > 0 && (
        <>
          <Heading>Recommended for Sandworm</Heading>
          <Rows {...props} models={recommended} offset={0} />
        </>
      )}
      {!isShowingAll && rest.length > 0 && (
        <button
          type="button"
          onClick={onShowAll}
          className="font-body text-ink-400 hover:text-ink-200 border-border-tertiary hover:border-ink-400 mt-2 w-full rounded-xl border border-dashed py-2.5 text-[12px] transition-colors"
        >
          + Show {rest.length} more models
        </button>
      )}
      {isShowingAll && rest.length > 0 && (
        <>
          <Heading>All Models</Heading>
          <Rows {...props} models={rest} offset={recommended.length} />
        </>
      )}
    </>
  );
}

export function Empty({
  children,
  isError,
}: {
  children: string;
  isError?: boolean;
}) {
  return (
    <div className="flex items-center justify-center py-12">
      <span
        className={
          isError
            ? "font-body text-xs text-rose-400"
            : "font-body text-ink-400 text-xs"
        }
      >
        {children}
      </span>
    </div>
  );
}

// `offset` is where this group starts in the one list the arrow keys walk
function Rows({
  models,
  offset,
  pendingId,
  focusedIndex,
  onChoose,
  registerRow,
}: ModelListProps & { models: NormalizedModel[]; offset: number }) {
  return models.map((model, position) => {
    const index = offset + position;
    return (
      <ModelRow
        key={model.id}
        model={model}
        isSelected={model.id === pendingId}
        isFocused={index === focusedIndex}
        onChoose={() => onChoose(model, index)}
        rowRef={element => registerRow(index, element)}
      />
    );
  });
}
