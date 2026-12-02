"use client"

import type { CSSProperties } from "react"

import { CHIP, QUESTIONS } from "@/constants/components/brief/brief-feedback"
import { changedPart } from "@/lib/brief/changed-part"
import { cn } from "@/lib/utils"
import type { BriefAnalysis, BriefChange } from "@/types/brief"

type BriefFeedbackProps = {
  analysis: BriefAnalysis
  // What is written now, so a suggestion can say what it would change
  text: string
  examples: string[]
  onReplace: (text: string) => void
  onChange: (change: BriefChange) => void
}

const stagger = (index: number) => ({ "--index": index }) as CSSProperties

export function BriefFeedback({
  analysis: { status, issues, missing },
  text,
  examples,
  onReplace,
  onChange,
}: BriefFeedbackProps) {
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

  if (status === "needs-answers") {
    return (
      <section className="flex flex-col gap-4" aria-live="polite">
        <p className="animate-fade-up text-sm font-medium">
          Filled in from what you wrote. Before I research, I need{" "}
          {missing.length === 1 ? "1 answer" : `${missing.length} answers`}. Tap one each, or type it above.
        </p>
        {missing.map((field, i) => {
          const { text, hint, answers } = QUESTIONS[field]

          return (
            <div key={field} className="animate-fade-up flex flex-col gap-2" style={stagger(i + 1)}>
              <p className="text-sm font-medium">{text}</p>
              <div className="flex flex-wrap gap-2">
                {answers.map(({ label, change }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onChange(change)}
                    className={cn(CHIP, change.field === "loss" && "text-error")}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-ink-400 text-xs">{hint}</p>
            </div>
          )
        })}
      </section>
    )
  }

  return (
    <p className="animate-fade-up text-sm font-medium" aria-live="polite">
      Filled in from what you wrote. Check them.
    </p>
  )
}
