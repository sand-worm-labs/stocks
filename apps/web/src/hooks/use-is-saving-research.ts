"use client";

import { useSyncExternalStore } from "react";

import { isSaving, watchSaving } from "@/lib/notebook/saving";

export const useIsSavingResearch = (strategyId: string) =>
  useSyncExternalStore(
    watchSaving,
    () => isSaving(strategyId),
    () => false
  );
