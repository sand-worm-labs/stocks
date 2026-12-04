"use client";

import { useState } from "react";
import { PiSlidersHorizontal } from "react-icons/pi";
import { toast } from "sonner";

import { useAgentModel, useAgentModels } from "@/lib/agent/model";

import { ModelPickerModal } from "./Model/ModelPickerModal";
import { ModelQuickSelect } from "./Model/ModelQuickSelect";

// Which model the chat runs on: Sandworm's own model picker, over Sandworm's own list of models, keeping the choice as the workspace's default
export function AgentModelSelect({
  isIconOnly = false,
}: {
  // One button that opens the whole list, for a box with no room to name the model
  isIconOnly?: boolean;
}) {
  const [selected, choose] = useAgentModel();
  const { models, isLoading, error } = useAgentModels();
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const pick = (id: string) => {
    setIsPickerOpen(false);
    choose(id).catch((failure: Error) =>
      toast.error(`Could not change the model. ${failure.message}`)
    );
  };

  const name = models.find(({ id }) => id === selected)?.name ?? selected;

  return (
    <>
      {isIconOnly ? (
        <button
          type="button"
          aria-label={`Model: ${name}`}
          title={`Model: ${name}`}
          onClick={() => setIsPickerOpen(true)}
          className="hover:bg-hover-bg flex size-9 items-center justify-center rounded-full transition-colors"
        >
          <PiSlidersHorizontal aria-hidden="true" size={19} />
        </button>
      ) : (
        <ModelQuickSelect
          models={models}
          selectedModelId={selected}
          onSelect={pick}
          onBrowseAll={() => setIsPickerOpen(true)}
        />
      )}
      <ModelPickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        models={models}
        isLoading={isLoading}
        error={error}
        selectedModelId={selected}
        onSelect={pick}
      />
    </>
  );
}
