import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/BackLink/BackLink";
import { LiveRules } from "@/components/PortfolioDetail/LiveRules";
import { Versions } from "@/components/Versions/Versions";
import { getActivity } from "@/lib/activity/source";
import { getStocks } from "@/lib/markets/source";
import { getPortfolio } from "@/lib/portfolios/source";
import { getRules } from "@/lib/rules/source";
import { toSpec } from "@/lib/rules/spec";
import { getSession } from "@/lib/session/source";
import { getOwnStrategy } from "@/lib/strategies/source";
import type { ModelDoc } from "@/lib/strategy/document";

export const metadata: Metadata = { title: "Rules" };

export default async function RulesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const portfolio = await getPortfolio((await params).id);
  if (!portfolio) notFound();
  const own = await getOwnStrategy(portfolio.id);
  if (!own) notFound();

  const rules = await getRules(portfolio);

  // The rules are there to read whatever the strategy has come to: being made, trading or closed
  const [stocks, activity, session] = await Promise.all([
    getStocks(),
    getActivity(portfolio.id),
    getSession(),
  ]);

  const doc: ModelDoc = {
    strategy: own.strategy,
    rules: rules.rules.flatMap(rule => toSpec(rule) ?? []),
  };

  const isTrading =
    portfolio.status === "live" || portfolio.status === "closed";

  return (
    // One that trades has its header and tabs from the layout; one being made has the studio for those, so this page gives the way back
    <div className="flex flex-col gap-6">
      {!isTrading && (
        <BackLink
          route="portfolio"
          slug={portfolio.id}
          label={portfolio.name}
        />
      )}
      {portfolio.own && (
        <Versions
          kind="rules"
          strategyId={portfolio.id}
          isTrading={portfolio.status !== "draft"}
        />
      )}
      <LiveRules
        portfolio={portfolio}
        stocks={stocks.map(({ symbol, liquidity, series }) => ({
          symbol,
          liquidity,
          series,
        }))}
        doc={doc}
        strategy={rules.strategy}
        checks={activity
          .filter(({ kind }) => kind === "checked" || kind === "locked")
          .slice(0, 4)}
        now={session.now}
      />
    </div>
  );
}
