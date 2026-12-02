"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { toast } from "sonner"

import { RULES_SAVED_EVENT } from "@/constants/rules"
import type { RuleSpec } from "@/lib/rules/spec"

const POLL_MS = 5000
// After the person's own change, the page asks again for itself; until it has, what the server holds is ahead of what is shown
const QUIET_MS = 10_000

// Watches the rules of a strategy still being looked over, and asks for the page again when they are changed from somewhere else: the person's
// AI, through the MCP, edits them while the page is open. It says so, so a rule that moved isn't a surprise.
export function RulesWatcher({ id, rules }: { id: string; rules: RuleSpec[] }) {
  const router = useRouter()
  const shown = useRef(JSON.stringify(rules))
  const quietUntil = useRef(0)

  useEffect(() => {
    shown.current = JSON.stringify(rules)
  }, [rules])

  useEffect(() => {
    const quiet = () => void (quietUntil.current = Date.now() + QUIET_MS)
    window.addEventListener(RULES_SAVED_EVENT, quiet)

    const look = async () => {
      if (document.hidden || Date.now() < quietUntil.current) return
      try {
        const response = await fetch(`/api/strategies/${encodeURIComponent(id)}/rules`, { cache: "no-store" })
        if (!response.ok) return
        const kept = (await response.json()) as { rules: { setting?: RuleSpec }[] }
        if (JSON.stringify(kept.rules.flatMap(({ setting }) => setting ?? [])) === shown.current) return

        quietUntil.current = Date.now() + QUIET_MS
        toast.info("Your AI changed the rules")
        router.refresh()
      } catch {}
    }

    const timer = setInterval(look, POLL_MS)
    return () => {
      window.removeEventListener(RULES_SAVED_EVENT, quiet)
      clearInterval(timer)
    }
  }, [id, router])

  return null
}
