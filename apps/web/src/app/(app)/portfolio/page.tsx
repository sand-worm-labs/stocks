import type { Metadata } from "next";

import { HoldingsEmpty } from "@/components/Holdings/HoldingsEmpty";
import { HoldingsSection } from "@/components/Holdings/HoldingsSection";
import { ActivityFeed } from "@/components/Home/ActivityFeed";
import { GreetingHeader } from "@/components/Home/GreetingHeader";
import { HomeLayout } from "@/components/Home/HomeLayout";
import { HomeSummaryLive } from "@/components/Home/HomeSummaryLive";
import { PortfolioPreviewsLive } from "@/components/Home/PortfolioPreviewsLive";
import { StockList } from "@/components/Home/StockList";
import { AddFundsDialog } from "@/components/PortfolioDetail/AddFundsDialog";
import { PortfoliosEmpty } from "@/components/Portfolios/PortfoliosEmpty";
import { PriceWarnings } from "@/components/Trading/PriceWarnings";
import { getHome } from "@/lib/home/source";
import { getStocks } from "@/lib/markets/source";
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
  const { now, network } = session;
  const isNew = home.portfolios.length === 0;

  return (
    <div className="flex flex-col gap-8">
      <GreetingHeader
        name={
          session.user.firstName && (
            <span className="pr-1 italic">{session.user.firstName}</span>
          )
        }
      />
      <HomeLayout
        rail={
          isNew ? (
            <StockList
              title="Popular stocks"
              stocks={home.popularStocks}
              link={{ route: "markets", label: "Markets →" }}
            />
          ) : (
            <ActivityFeed activity={home.activity} now={now} />
          )
        }
      >
        {isNew ? (
          <PortfoliosEmpty />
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
