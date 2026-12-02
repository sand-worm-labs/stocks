"use client"

import type { CSSProperties } from "react"

import { BRIEF_BUDGETS, BRIEF_GOALS, BRIEF_HORIZONS } from "@/constants/brief"
import { changedPart } from "@/lib/brief/changed-part"
import type { BriefAnalysis, BriefQuestion , MissingField } from "@/types/brief"

const QUESTIONS: Record<MissingField, BriefQuestion> = {
  goal: {
    text: "What is this for?",
    hint: "Growth takes more risk than income.",
    answers: BRIEF_GOALS.map((value) => ({ label: value, change: { field: "goal", value } })),
  },
  horizon: {
    text: "How long will you hold?",
    hint: "Short horizons get less risky mixes.",
    answers: BRIEF_HORIZONS.map((value) => ({ label: value, change: { field: "horizon", value } })),
  },
  loss: {
    text: "How big a fall could you sit through without selling?",
    hint: "The backtest has to stay above this, or I'll flag it.",
    answers: [10, 20, 35].map((value) => ({ label: `−${value}%`, change: { field: "loss", value } })),
  },
  budget: {
    text: "How much do you want to put in?",
    hint: "You have 0 USDC now; claim free test USDC to try it.",
    answers: BRIEF_BUDGETS.map((value) => ({
      label: `${value.toLocaleString("en-US")} USDC`,
      change: { field: "budget", value },
    })),
  },
}

const CHIP =
  "border-border hover:border-primary hover:bg-hover-bg dark:border-border-tertiary dark:hover:bg-sidebar-hover rounded-full border px-3.5 py-1.5 text-left text-sm transition-[background-color,border-color] duration-200 ease-out"

type BriefFeedbackProps = {
  analysis: BriefAnalysis
  // What is written now, so a suggestion can say what it would change
  text: string
  examples: string[]
  onReplace: (text: string) => void
}

const stagger = (index: number) => ({ "--index": index }) as CSSProperties

export function BriefFeedback({ analysis: { status, issues }, text, examples, onReplace }: BriefFeedbackProps) {
  if (status === "empty" || status === "unreadable") {
    return (
      <section className="flex flex-col gap-2" aria-live="polite">
        <p className="animate-fade-up text-sm font-medium">I couldn&apos;t find an investing goal in that.</p>
        <p className="animate-fade-up text-ink-400 text-sm" style={stagger(1)}>
          Tell me how much, for how long and what you can stomach losing. Something like:
        </p>
        <div className="animate-fade-up flex flex-col items-start gap-1.5" style={stagger(2)}>
          {examples.slice(0, 2).map((example) => (
            <button
              key={example}
              type="button"
              title={example}
              onClick={() => onReplace(example)}
              className={`${CHIP} max-w-full truncate`}
            >
              {example}
            </button>
          ))}
        </div>
      </section>
    )
  }

  if (status === "unrealistic") {
    return (
      <section className="animate-fade-up flex flex-col gap-1" aria-live="polite">
        {issues.map(({ message, fixes }) => (
          <div key={message} className="flex flex-col gap-2">
            <p className="text-error text-[13px] leading-5">{message}</p>
            <div className="flex flex-wrap gap-2">
              {fixes.map((fix) => {
                const change = changedPart(text, fix)
                const isSmall = change.length > 0 && change.length <= 40
                return (
                  <button
                    key={fix}
                    type="button"
                    title={fix}
                    onClick={() => onReplace(fix)}
                    className="border-error/40 text-error hover:bg-error/10 hover:border-error max-w-full truncate rounded-full border px-3.5 py-1 text-xs font-medium transition-colors"
                  >
                    {isSmall ? `Use ${change}` : fix}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>
    )
  }

  // Anything still missing (goal, horizon, loss, budget) is asked after the idea is sent, in the strategy's chat, so the page takes only the prompt
  return null
}
