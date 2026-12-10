import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { LiveRules } from "@/components/PortfolioDetail/LiveRules";
import { Versions } from "@/components/Versions/Versions";
import { routeHref } from "@/config/routes";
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
  // One being made has its rules in the workspace, so an old link to them goes there
  if (portfolio.status !== "live" && portfolio.status !== "closed")
    redirect(routeHref("portfolio", undefined, portfolio.id) ?? "/strategies");
  const own = await getOwnStrategy(portfolio.id);
  if (!own) notFound();

  const rules = await getRules(portfolio);

  const [stocks, activity, session] = await Promise.all([
    getStocks(),
    getActivity(portfolio.id),
    getSession(),
  ]);

  const doc: ModelDoc = {
    strategy: own.strategy,
    rules: rules.rules.flatMap(rule => toSpec(rule) ?? []),
  };

  return (
    <div className="flex flex-col gap-6">
      {portfolio.own && (
        <Versions
          kind="rules"
          strategyId={portfolio.id}
          isTrading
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
