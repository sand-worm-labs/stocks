"use client"

import { useSyncExternalStore } from "react"

import { call } from "@/lib/strategies/client"

export type AgentModel = {
  id: string
  name: string
  provider: string
  contextLength: number | null
  promptPricePerM: number | null
  outputPricePerM: number | null
  isFree: boolean
}

// OpenRouter picks the model when none is chosen
export const AUTO_MODEL_ID = "openrouter/auto"
// The ones offered first, before the long list
export const SUGGESTED_MODEL_IDS = ["anthropic/claude-sonnet-4.5", "openai/gpt-4.1-mini", "google/gemini-2.5-flash", "deepseek/deepseek-v3.2"]

const KEY = "stocks:agent-model"
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener))

// The model is kept in this browser until the chat is run on a model of the person's choosing; reading it is reading the browser
const read = () => window.localStorage.getItem(KEY) ?? AUTO_MODEL_ID

export function useAgentModel() {
  const modelId = useSyncExternalStore(subscribe, read, () => AUTO_MODEL_ID)
  const choose = (id: string) => {
    window.localStorage.setItem(KEY, id)
    listeners.forEach((listener) => listener())
  }
  return [modelId, choose] as const
}

export const loadModels = () => call<AgentModel[]>("/api/agent/models", "GET")

const priceText = (value: number | null) => (value === null ? "?" : value < 1 ? value.toFixed(2) : value.toFixed(value < 10 ? 1 : 0))

export const priceOf = ({ isFree, promptPricePerM, outputPricePerM }: AgentModel) =>
  isFree ? "Free" : `$${priceText(promptPricePerM)} in · $${priceText(outputPricePerM)} out per 1M`
