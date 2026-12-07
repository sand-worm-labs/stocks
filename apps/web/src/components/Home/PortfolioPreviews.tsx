import { SectionHeader } from "@/components/SectionHeader/SectionHeader";
import { formatCount } from "@/lib/format";
import { rankByValue } from "@/lib/portfolios/portfolio";
import type { Portfolio } from "@/types/portfolios";
import type { Session } from "@/types/session";

import { NewPortfolioCard } from "./NewPortfolioCard";
import { PortfolioPreviewCard } from "./PortfolioPreviewCard";

const SHOWN = 5;

export function PortfolioPreviews({
  portfolios,
  mode,
}: {
  portfolios: Portfolio[];
  mode: Session["network"]["mode"];
}) {
  const ranked = rankByValue(portfolios);
  const drafts = portfolios.filter(({ status }) => status === "draft").length;
  const meta = [
    formatCount(ranked.length, "live strategy"),
    drafts ? formatCount(drafts, "draft") : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader
        title="Your strategies"
        meta={meta}
        link={{ route: "portfolios", label: "See all →" }}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ranked.slice(0, SHOWN).map((portfolio, index) => (
          <PortfolioPreviewCard
            key={portfolio.id}
            portfolio={portfolio}
            index={index}
            mode={mode}
          />
        ))}
        <NewPortfolioCard />
      </div>
    </section>
  );
}
