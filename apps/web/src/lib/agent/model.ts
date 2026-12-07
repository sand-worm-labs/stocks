"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { callSandwormGraphql } from "@/lib/sandworm/browser";

// A model as Sandworm's model picker takes it, made from what OpenRouter says (the same as `useOpenRouterModel` in sandworm-web)
export interface NormalizedModel {
  id: string;
  name: string;
  provider: string;
  contextLength: number | null;
  isFree: boolean;
  promptPricePerM: number | null;
  outputPricePerM: number | null;
  inputModalities: string[];
  outputModalities: string[];
  supportsTools: boolean;
  isReasoning: boolean;
  description: string | null;
}

type RawModel = {
  id: string;
  name: string;
  details: {
    contextLength?: number | null;
    topProvider?: { contextLength?: number | null } | null;
    pricing?: { prompt?: string | null; completion?: string | null } | null;
    details?: {
      architecture?: {
        inputModalities?: string[] | null;
        outputModalities?: string[] | null;
      } | null;
    } | null;
    supportedParameters?: string[] | null;
    description?: string | null;
  } | null;
};

// OpenRouter picks the model when none is chosen
export const AUTO_MODEL_ID = "openrouter/auto";

const REASONING_KEYWORDS = [
  "r1",
  "thinking",
  "o1",
  "o3",
  "o4",
  "qwq",
  "reasoning",
];

const parsePricePerM = (raw: string | null | undefined) => {
  if (!raw) return null;
  const parsed = parseFloat(raw);
  return Number.isNaN(parsed) ? null : parsed * 1_000_000;
};

const isReasoningId = (id: string) =>
  REASONING_KEYWORDS.some(keyword => id.toLowerCase().includes(keyword));

function normalizeModel(raw: RawModel): NormalizedModel {
  const details = raw.details;
  const promptRaw = details?.pricing?.prompt
    ? parseFloat(details.pricing.prompt)
    : null;

  return {
    id: raw.id,
    name: raw.name,
    provider: raw.id.split("/")[0] ?? "unknown",
    contextLength:
      details?.contextLength ?? details?.topProvider?.contextLength ?? null,
    isFree: promptRaw === 0 || raw.id.endsWith(":free"),
    promptPricePerM: parsePricePerM(details?.pricing?.prompt),
    outputPricePerM: parsePricePerM(details?.pricing?.completion),
    inputModalities: details?.details?.architecture?.inputModalities ?? [
      "text",
    ],
    outputModalities: details?.details?.architecture?.outputModalities ?? [
      "text",
    ],
    supportsTools: (details?.supportedParameters ?? []).includes("tools"),
    isReasoning: isReasoningId(raw.id),
    description: details?.description ?? null,
  };
}

const MODELS_QUERY = "query { openRouterModels { id name details } }";
const WORKSPACE_MODEL_QUERY =
  "query ($workspaceId: String!) { getWorkspace(workspaceId: $workspaceId) { assistantModel } }";
const SET_MODEL_MUTATION =
  "mutation ($workspaceId: String!, $model: String!) { setWorkspaceDefaultAiModel(workspaceId: $workspaceId, model: $model) }";

// The list is the same for everyone, so every picker on a page shares one read of it
let modelsRead: Promise<NormalizedModel[]> | undefined;

export function useAgentModels() {
  const [models, setModels] = useState<NormalizedModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isCurrent = true;
    modelsRead ??= callSandwormGraphql<{ openRouterModels: RawModel[] }>(
      MODELS_QUERY
    ).then(({ openRouterModels }) => openRouterModels.map(normalizeModel));
    modelsRead
      .then(loaded => isCurrent && setModels(loaded))
      .catch((failure: Error) => {
        modelsRead = undefined;
        if (isCurrent) setError(failure);
      })
      .finally(() => isCurrent && setIsLoading(false));
    return () => {
      isCurrent = false;
    };
  }, []);

  return { models, isLoading, error };
}

// Their personal workspace, where anything done for them from here is done. A Sandworm not yet updated has none to ask for, and the one they
// last had open is the nearest to it (the same as the API's `workspaceId`).
async function readWorkspaceId() {
  try {
    const { getPersonalWorkspace } = await callSandwormGraphql<{
      getPersonalWorkspace: { id: string };
    }>("query { getPersonalWorkspace { id } }");
    return getPersonalWorkspace.id;
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !error.message.includes("getPersonalWorkspace")
    )
      throw error;
    const { getUserWorkspaceInfo } = await callSandwormGraphql<{
      getUserWorkspaceInfo: { id: string };
    }>("query { getUserWorkspaceInfo { id } }");
    return getUserWorkspaceInfo.id;
  }
}

let workspaceRead: Promise<{ id: string; model: string }> | undefined;

function loadWorkspace() {
  workspaceRead ??= readWorkspaceId()
    .then(async workspaceId => {
      const { getWorkspace } = await callSandwormGraphql<{
        getWorkspace: { assistantModel: string };
      }>(WORKSPACE_MODEL_QUERY, { workspaceId });
      return { id: workspaceId, model: getWorkspace.assistantModel };
    })
    .catch((failure: unknown) => {
      workspaceRead = undefined;
      throw failure;
    });
  return workspaceRead;
}

// Which model the workspace chats with, shared by every picker and by the chat that sends it
let chosen: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => (
  listeners.add(listener),
  () => void listeners.delete(listener)
);
const tell = () => listeners.forEach(listener => listener());

/// The model the person chats with, once it is known: their pick here, else their workspace's default. Waits for the workspace, so work
/// started as the page opens runs on their model and not on the stand-in shown until it loads. Unreadable, OpenRouter picks.
export async function readAgentModel() {
  if (chosen !== null) return chosen;
  try {
    const { model } = await loadWorkspace();
    return chosen ?? (model || AUTO_MODEL_ID);
  } catch {
    return AUTO_MODEL_ID;
  }
}

// The model is the Sandworm workspace's default, as in Sandworm's own chat: picking one here picks it there, and the other way round
export function useAgentModel() {
  const modelId = useSyncExternalStore(
    subscribe,
    () => chosen ?? AUTO_MODEL_ID,
    () => AUTO_MODEL_ID
  );

  useEffect(() => {
    loadWorkspace().then(
      ({ model }) => {
        if (chosen !== null) return;
        chosen = model || AUTO_MODEL_ID;
        tell();
      },
      () => undefined
    );
  }, []);

  const choose = async (id: string) => {
    const before = chosen;
    chosen = id;
    tell();
    try {
      const { id: workspaceId } = await loadWorkspace();
      await callSandwormGraphql(SET_MODEL_MUTATION, { workspaceId, model: id });
    } catch (error) {
      chosen = before;
      tell();
      throw error;
    }
  };
  return [modelId, choose] as const;
}
