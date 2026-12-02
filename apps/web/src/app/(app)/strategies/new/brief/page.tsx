import type { Metadata } from "next"

import { BriefOrb } from "@/components/Brief/BriefOrb"
import { BriefTabs } from "@/components/Brief/BriefTabs"
import { BriefWorkspace } from "@/components/Brief/BriefWorkspace"
import { StartingStrategy } from "@/components/Brief/StartingStrategy"
import { StockShortcuts } from "@/components/Brief/StockShortcuts"
import { FlowLayout } from "@/components/Flow/FlowLayout"
import { StepProgress } from "@/components/Flow/StepProgress"
import { displayFont } from "@/config/fonts"
import { getBriefDraft } from "@/lib/brief/source"
import { byLiquidity } from "@/lib/markets/filter"
import { getMarketSummary, getStocks } from "@/lib/markets/source"
import { isBuyable } from "@/lib/markets/stock"
import { getStarter } from "@/lib/onboarding/source"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Idea" }

export default async function BriefPage({
  searchParams,
}: {
  searchParams: Promise<{ starter?: string; idea?: string; start?: string }>
}) {
  const [{ starter, idea, start }, draft, stocks, summary] = await Promise.all([
    searchParams,
    getBriefDraft(),
    getStocks(),
    getMarketSummary(),
  ])
  const chosen = await getStarter(starter)

  if (chosen && start === "1")
    return <StartingStrategy title={chosen.title} brief={chosen.brief} starterId={chosen.id} />

  return (
    <div className="relative mx-auto w-full max-w-[820px]">
      <FlowLayout steps={<StepProgress current="brief" />}>
        {/* One column, with room around the header, that still fits a screen without scrolling */}
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-6 pt-4">
            <BriefOrb />
            <h1
              className={cn(
                displayFont.className,
                "text-center text-[40px] leading-[44px] font-normal tracking-tight text-balance [-webkit-text-stroke:1px_currentColor] md:text-[56px] md:leading-[60px] md:[-webkit-text-stroke:1.5px_currentColor]"
              )}
            >
              What should this strategy do?
            </h1>
          </div>
          <BriefTabs current="brief" />
          <BriefWorkspace
            key={idea ?? chosen?.id}
            initialText={idea?.slice(0, 2000) ?? chosen?.brief ?? draft.text}
            examples={draft.examples}
            shortcuts={
              <StockShortcuts stocks={stocks.filter(isBuyable).sort(byLiquidity).slice(0, 5)} total={summary.buyable} />
            }
          />
        </div>
      </FlowLayout>
    </div>
  )
}
