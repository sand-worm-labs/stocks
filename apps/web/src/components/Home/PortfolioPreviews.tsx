import { SectionHeader } from "@/components/SectionHeader/SectionHeader";
import { formatCount } from "@/lib/format";
import { rankByValue } from "@/lib/portfolios/portfolio";
import type { Portfolio } from "@/types/portfolios";
import type { Session } from "@/types/session";

import { PortfolioPreviewCard } from "./PortfolioPreviewCard";

const SHOWN = 6;

export function PortfolioPreviews({
  portfolios,
  mode,
}: {
  portfolios: Portfolio[];
  mode: Session["network"]["mode"];
}) {
  const ranked = rankByValue(portfolios);
  const drafts = portfolios.filter(({ status }) => status === "draft");
  const meta = [
    formatCount(ranked.length, "live strategy"),
    drafts.length ? formatCount(drafts.length, "draft") : "",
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
        {[...ranked, ...drafts].slice(0, SHOWN).map((portfolio, index) => (
          <PortfolioPreviewCard
            key={portfolio.id}
            portfolio={portfolio}
            index={index}
            mode={mode}
          />
        ))}
      </div>
    </section>
  );
}
