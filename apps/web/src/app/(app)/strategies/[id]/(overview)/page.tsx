import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DesignStudio } from "@/components/Design/DesignStudio";
import { CantMeetView } from "@/components/Flow/CantMeetView";
import { ExitsCard } from "@/components/PortfolioDetail/ExitsCard";
import { HoldingsTable } from "@/components/PortfolioDetail/HoldingsTable";
import { PortfolioHeroLive } from "@/components/PortfolioDetail/PortfolioHeroLive";
import { PortfolioShell } from "@/components/PortfolioDetail/PortfolioShell";
import { RebalanceCard } from "@/components/PortfolioDetail/RebalanceCard";
import { RecentActivity } from "@/components/PortfolioDetail/RecentActivity";
import { ValueCard } from "@/components/PortfolioDetail/ValueCard";
import { ClosedNotice } from "@/components/Strategy/ClosedNotice";
import { DraftWorkspace } from "@/components/Workspace/DraftWorkspace";
import { getActivity } from "@/lib/activity/source";
import { getCantMeetScript } from "@/lib/agent/source";
import { getBenchmarks } from "@/lib/benchmarks/source";
import { findNamedStocks } from "@/lib/markets/categories";
import {
  getCategories,
  getMarketSummary,
  getStocks,
} from "@/lib/markets/source";
import { getHeldAddresses } from "@/lib/portfolios/addresses";
import { getChartData } from "@/lib/portfolios/chart";
import { getPortfolio } from "@/lib/portfolios/source";
import { findMaxWeight } from "@/lib/rules/readings";
import { getRules } from "@/lib/rules/source";
import { getSession } from "@/lib/session/source";
import { getOwnStrategy } from "@/lib/strategies/source";
import { getStrategy } from "@/lib/strategy/source";

export const metadata: Metadata = { title: "Strategy" };

export default async function PortfolioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const portfolio = await getPortfolio(id);
  if (!portfolio) notFound();
  // A new strategy is designed by the person's AI on this page while they watch, then becomes the draft to confirm
  if (portfolio.status === "draft" && portfolio.stage === "designing")
    return <DesignStudio id={portfolio.id} brief={portfolio.brief} />;
  if (portfolio.status === "draft")
    return <DraftWorkspace portfolio={portfolio} />;

  const [{ rules }, stocks, summary, categories] = await Promise.all([
    getRules(portfolio),
    getStocks(),
    getMarketSummary(),
    getCategories(),
  ]);

  if (portfolio.status === "unbuildable") {
    const script = await getCantMeetScript(portfolio);

    return (
      <CantMeetView
        portfolio={portfolio}
        rules={rules}
        universe={findNamedStocks(portfolio.brief, categories, stocks)}
        summary={summary}
        script={script}
      />
    );
  }

  if (portfolio.status === "closed") {
    const [session, activity] = await Promise.all([
      getSession(),
      getActivity(id),
    ]);
    return (
      <PortfolioShell portfolio={portfolio} current="overview">
        <ClosedNotice id={id} closedAt={portfolio.closedAt} />
        <RecentActivity
          portfolioId={id}
          activity={activity}
          now={session.now}
        />
      </PortfolioShell>
    );
  }

  const [session, activity, benchmarks, addresses, strategy, own] =
    await Promise.all([
      getSession(),
      getActivity(id),
      getBenchmarks(),
      getHeldAddresses([portfolio]),
      getStrategy(portfolio),
      getOwnStrategy(id),
    ]);

  const chart = await getChartData([portfolio], benchmarks).catch(
    () => undefined
  );

  return (
    <PortfolioShell portfolio={portfolio} current="overview">
      <PortfolioHeroLive portfolio={portfolio} addresses={addresses} />
      <ValueCard
        portfolio={portfolio}
        benchmarks={benchmarks}
        now={session.now}
        chart={chart}
      />
      <HoldingsTable
        portfolio={portfolio}
        cap={findMaxWeight(rules) ?? 1}
        addresses={addresses}
        mode={session.network.mode}
      />
      {own?.funding?.mode === "testnet" && <RebalanceCard id={id} />}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ExitsCard portfolio={portfolio} rules={rules} strategy={strategy} />
        <RecentActivity
          portfolioId={id}
          activity={activity}
          now={session.now}
        />
      </div>
    </PortfolioShell>
  );
}
