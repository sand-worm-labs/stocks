import { AgentRobot } from "@/components/Brief/AgentRobot";
import { BriefTabs } from "@/components/Brief/BriefTabs";
import { BriefWorkspace } from "@/components/Brief/BriefWorkspace";
import { StartStudio } from "@/components/Brief/StartStudio";
import { StockShortcuts } from "@/components/Brief/StockShortcuts";
import { StockPicker } from "@/components/StockPicker/StockPicker";
import { getBriefDraft } from "@/lib/brief/source";
import { compareLiquidity } from "@/lib/markets/filter";
import {
  getCategories,
  getMarketSummary,
  getStocks,
} from "@/lib/markets/source";
import { isBuyable } from "@/lib/markets/stock";
import { getOwnerId } from "@/lib/strategies/source";

// What the idea box starts with: words carried in from a link, or else nothing, so the hint shows. `key` starts it afresh when they change.
type StartPageProps = { briefText?: string; briefKey?: string };

/// Both ways to start a strategy, on one page: the idea, and stocks or a category. Both routes draw this, so switching between them is
/// in place, with everything both tabs need read once.
export async function StartPage({ briefText, briefKey }: StartPageProps) {
  const [ownerId, draft, stocks, categories, summary] = await Promise.all([
    getOwnerId(),
    getBriefDraft(),
    getStocks(),
    getCategories(),
    getMarketSummary(),
  ]);
  const shortcuts = stocks.filter(isBuyable).sort(compareLiquidity).slice(0, 5);

  const brief = (
    <BriefWorkspace
      key={briefKey}
      isSignedIn={Boolean(ownerId)}
      initialText={briefText ?? ""}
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
    <StartStudio>
      <BriefTabs mascot={<AgentRobot />} panels={{ brief, stockPicker }} />
    </StartStudio>
  );
}
