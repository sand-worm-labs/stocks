import type { Metadata } from "next"

import { BriefTabs } from "@/components/Brief/BriefTabs"
import { BriefWorkspace } from "@/components/Brief/BriefWorkspace"
import { StockShortcuts } from "@/components/Brief/StockShortcuts"
import { FlowLayout } from "@/components/Flow/FlowLayout"
import { StepProgress } from "@/components/Flow/StepProgress"
import { getBriefDraft } from "@/lib/brief/source"
import { byLiquidity } from "@/lib/markets/filter"
import { getMarketSummary, getStocks } from "@/lib/markets/source"
import { isBuyable } from "@/lib/markets/stock"
import { getStarter } from "@/lib/onboarding/source"

export const metadata: Metadata = { title: "Idea" }

export default async function BriefPage({
  searchParams,
}: {
  searchParams: Promise<{ starter?: string; idea?: string }>
}) {
  const [{ starter, idea }, draft, stocks, summary] = await Promise.all([
    searchParams,
    getBriefDraft(),
    getStocks(),
    getMarketSummary(),
  ])
  const chosen = await getStarter(starter)

  return (
    <div className="mx-auto w-full max-w-[820px]">
      <FlowLayout steps={<StepProgress current="brief" />}>
        {/* One column with tight spacing, so the whole step fits a screen without scrolling */}
        <div className="flex flex-col gap-4">
          <h1 className="text-center text-2xl font-medium md:text-[32px] md:leading-10">
            What should this strategy do?
          </h1>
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
