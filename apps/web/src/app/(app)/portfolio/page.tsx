import type { Metadata } from "next";

import { HoldingsEmpty } from "@/components/Holdings/HoldingsEmpty";
import { HoldingsSection } from "@/components/Holdings/HoldingsSection";
import { ActivityFeed } from "@/components/Home/ActivityFeed";
import { AttentionList } from "@/components/Home/AttentionList";
import { GettingStarted } from "@/components/Home/GettingStarted";
import { HomeLayout } from "@/components/Home/HomeLayout";
import { HomeSummaryLive } from "@/components/Home/HomeSummaryLive";
import { PortfolioPreviewsLive } from "@/components/Home/PortfolioPreviewsLive";
import { StarterPortfolios } from "@/components/Home/StarterPortfolios";
import { StockList } from "@/components/Home/StockList";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { AddFundsDialog } from "@/components/PortfolioDetail/AddFundsDialog";
import { PriceWarnings } from "@/components/Trading/PriceWarnings";
import { getHome } from "@/lib/home/source";
import { getStocks } from "@/lib/markets/source";
import { pickStarters } from "@/lib/onboarding/starters";
import { getSession } from "@/lib/session/source";

export const metadata: Metadata = { title: "Portfolio" };

type PortfolioPageProps = {
  searchParams: Promise<{ view?: string; q?: string }>;
};

// Everything a person has, on one page: what it is worth, their strategies and every stock they hold
export default async function PortfolioPage({
  searchParams,
}: PortfolioPageProps) {
  const { view, q: search = "" } = await searchParams;
  const [session, home, stocks] = await Promise.all([
    getSession(),
    getHome(),
    getStocks(),
  ]);
  const { now, interests, network } = session;
  const isNew = home.portfolios.length === 0;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        icon="holdings"
        title="Portfolio"
        description="Your money, your strategies and every stock you hold"
      />
      <HomeLayout
        rail={
          isNew ? (
            <>
              <GettingStarted hasPortfolio={false} hasBought={false} />
              <StockList
                title="Popular stocks"
                stocks={home.popularStocks}
                link={{ route: "markets", label: "Markets →" }}
              />
            </>
          ) : (
            <>
              <GettingStarted hasPortfolio hasBought={home.hasBought} />
              <ActivityFeed activity={home.activity} now={now} />
            </>
          )
        }
      >
        {isNew ? (
          <StarterPortfolios
            starters={pickStarters(home.starters, interests)}
          />
        ) : (
          <>
            <PriceWarnings portfolios={home.portfolios} />
            {/* Until something is traded there is no money to sum up, only zeros */}
            {home.hasBought ? (
              <HomeSummaryLive
                portfolios={home.portfolios}
                addresses={home.addresses}
                benchmarks={home.benchmarks}
                chart={home.chart}
                now={now}
                addFunds={
                  home.addFunds && <AddFundsDialog {...home.addFunds} />
                }
              />
            ) : (
              <HoldingsEmpty />
            )}
            <PortfolioPreviewsLive
              portfolios={home.portfolios}
              addresses={home.addresses}
              mode={network.mode}
            />
            <AttentionList items={home.attention} />
          </>
        )}
      </HomeLayout>
      <HoldingsSection
        portfolios={home.portfolios}
        addresses={home.addresses}
        names={stocks.map(({ symbol, name }) => ({ symbol, name }))}
        view={view === "stocks" ? "stocks" : "models"}
        query={search}
      />
    </div>
  );
}
