"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useAgentModel, useAgentModels } from "@/lib/agent/model";

import { ModelPickerModal } from "./Model/ModelPickerModal";
import { ModelQuickSelect } from "./Model/ModelQuickSelect";

// Which model the chat runs on: Sandworm's own model picker, over Sandworm's own list of models, keeping the choice as the workspace's default
export function AgentModelSelect() {
  const [selected, choose] = useAgentModel();
  const { models, isLoading, error } = useAgentModels();
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const pick = (id: string) => {
    setIsPickerOpen(false);
    choose(id).catch((failure: Error) =>
      toast.error(`Could not change the model. ${failure.message}`)
    );
  };

  return (
    <>
      <ModelQuickSelect
        models={models}
        selectedModelId={selected}
        onSelect={pick}
        onBrowseAll={() => setIsPickerOpen(true)}
      />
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
