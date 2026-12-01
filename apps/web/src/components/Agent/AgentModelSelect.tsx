"use client"

import { useEffect, useMemo, useState } from "react"
import { PiCaretDown, PiCheck } from "react-icons/pi"

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { SearchField } from "@/components/ui/search-field"
import { AUTO_MODEL_ID, type AgentModel, loadModels, priceOf, SUGGESTED_MODEL_IDS, useAgentModel } from "@/lib/agent/model"
import { cn } from "@/lib/utils"

const MOST_SHOWN = 60

const matches = (model: AgentModel, needle: string) => `${model.name} ${model.id}`.toLowerCase().includes(needle)

function shortName(id: string, models: AgentModel[]) {
  if (id === AUTO_MODEL_ID) return "Auto"
  return models.find((model) => model.id === id)?.name.replace(/^[^:]+:\s*/, "") ?? id.split("/").pop() ?? id
}

// Which model the chat runs on, picked from what OpenRouter offers, as in Sandworm's own chat. It stands where the network used to be chosen:
// the network follows the wallet, and Settings can change it.
export function AgentModelSelect() {
  const [selected, choose] = useAgentModel()
  const [models, setModels] = useState<AgentModel[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState("")

  useEffect(() => {
    if (!isOpen || models.length) return
    loadModels().then(setModels, () => setModels([]))
  }, [isOpen, models.length])

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (needle) return models.filter((model) => matches(model, needle)).slice(0, MOST_SHOWN)
    const suggested = SUGGESTED_MODEL_IDS.flatMap((id) => models.find((model) => model.id === id) ?? [])
    const rest = models.filter((model) => !SUGGESTED_MODEL_IDS.includes(model.id))
    return [...suggested, ...rest].slice(0, MOST_SHOWN)
  }, [models, search])

  const pick = (id: string) => {
    choose(id)
    setIsOpen(false)
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        aria-label="Model"
        className="text-ink-400 hover:text-ink-100 hover:bg-hover-bg hover:border-hover-border dark:hover:bg-sidebar-hover flex min-h-8 max-w-[11rem] min-w-0 items-center gap-1.5 rounded-full border border-transparent px-3 text-xs transition-[background-color,border-color,color] duration-200 ease-out sm:max-w-[14rem]"
      >
        <span className="truncate">{shortName(selected, models)}</span>
        <PiCaretDown size={12} aria-hidden="true" className="flex-none" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-2">
        <SearchField value={search} onChange={setSearch} label="Search models" placeholder="Search models" appearance="card" />
        <ul className="mt-2 max-h-72 overflow-y-auto">
          {!search && <ModelRow name="Auto" detail="OpenRouter picks for each message" isSelected={selected === AUTO_MODEL_ID} onPick={() => pick(AUTO_MODEL_ID)} />}
          {shown.map((model) => (
            <ModelRow key={model.id} name={model.name} detail={`${model.provider} · ${priceOf(model)}`} isSelected={selected === model.id} onPick={() => pick(model.id)} />
          ))}
          {!shown.length && <li className="text-ink-400 px-3 py-6 text-center text-sm">{models.length ? "No model matches" : "Loading models…"}</li>}
        </ul>
        <p className="text-ink-400 border-border-tertiary mt-2 border-t px-2 pt-2 text-xs">Your choice is kept on this device.</p>
      </PopoverContent>
    </Popover>
  )
}

function ModelRow({ name, detail, isSelected, onPick }: { name: string; detail: string; isSelected: boolean; onPick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onPick} className={cn("hover:bg-hover-bg flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left", isSelected && "bg-hover-bg")}>
        <span className="min-w-0 flex-1">
          <span className="text-ink-100 block truncate text-sm">{name}</span>
          <span className="text-ink-400 block truncate text-xs">{detail}</span>
        </span>
        {isSelected && <PiCheck size={16} aria-hidden="true" className="flex-none" />}
      </button>
    </li>
  )
}
