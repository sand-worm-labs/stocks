import { BriefOrb } from "@/components/Brief/BriefOrb";
import { BriefTabs } from "@/components/Brief/BriefTabs";
import { BriefWorkspace } from "@/components/Brief/BriefWorkspace";
import { StockShortcuts } from "@/components/Brief/StockShortcuts";
import { FlowLayout } from "@/components/Flow/FlowLayout";
import { StepProgress } from "@/components/Flow/StepProgress";
import { StockPicker } from "@/components/StockPicker/StockPicker";
import { getBriefDraft } from "@/lib/brief/source";
import { byLiquidity } from "@/lib/markets/filter";
import {
  getCategories,
  getMarketSummary,
  getStocks,
} from "@/lib/markets/source";
import { isBuyable } from "@/lib/markets/stock";

// What the idea box starts with: words carried in from a link or a starter, or else the saved draft. `key` starts it afresh when they change.
type StartPageProps = { briefText?: string; briefKey?: string };

/// Both ways to start a strategy, on one page: the idea, and stocks or a category. Both routes draw this, so switching between them is
/// in place, with everything both tabs need read once.
export async function StartPage({ briefText, briefKey }: StartPageProps) {
  const [draft, stocks, categories, summary] = await Promise.all([
    getBriefDraft(),
    getStocks(),
    getCategories(),
    getMarketSummary(),
  ]);
  const shortcuts = stocks.filter(isBuyable).sort(byLiquidity).slice(0, 5);

  const brief = (
    <BriefWorkspace
      key={briefKey}
      initialText={briefText ?? draft.text}
      examples={draft.examples}
      shortcuts={<StockShortcuts stocks={shortcuts} total={summary.buyable} />}
    />
  );
  const stockPicker = (
    <StockPicker
      stocks={stocks}
      categories={categories.filter(({ symbols }) => symbols.length)}
      buyableCount={summary.buyable}
    />
  );

  return (
    <div className="relative mx-auto w-full max-w-[820px]">
      <FlowLayout steps={<StepProgress current="brief" />}>
        <BriefTabs orb={<BriefOrb />} panels={{ brief, stockPicker }} />
      </FlowLayout>
    </div>
  );
}
