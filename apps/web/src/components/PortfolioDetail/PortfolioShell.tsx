import type { ReactNode } from "react";

import { AgentWorkspace } from "@/components/Agent/AgentWorkspace";
import { FlowLayout } from "@/components/Flow/FlowLayout";
import { PortfolioBreadcrumb } from "@/components/Flow/PortfolioBreadcrumb";
import { StrategyNotebook } from "@/components/Notebook/StrategyNotebook";
import { StrategyManage } from "@/components/Strategy/StrategyManage";
import { PriceWarnings } from "@/components/Trading/PriceWarnings";
import { RecordPendingTrade } from "@/components/Trading/RecordPendingTrade";
import { Versions } from "@/components/Versions/Versions";
import { SourcesPanel } from "@/components/Workspace/SourcesPanel";
import { getLiveScript } from "@/lib/agent/source";
import { computePortfolioValue } from "@/lib/portfolios/portfolio";
import { findMaxWeight } from "@/lib/rules/readings";
import { getRules } from "@/lib/rules/source";
import { getSession } from "@/lib/session/source";
import type { Portfolio } from "@/types/portfolios";

import type { PortfolioTab } from "@/types/ui";
import { AddFundsDialog } from "./AddFundsDialog";
import { PortfolioHeader } from "./PortfolioHeader";
import { SellDialog } from "./SellDialog";

export async function PortfolioShell({
  portfolio,
  current,
  children,
}: {
  portfolio: Portfolio;
  current: PortfolioTab;
  children: ReactNode;
}) {
  const [session, { rules }, script] = await Promise.all([
    getSession(),
    getRules(portfolio),
    getLiveScript(portfolio),
  ]);
  const { mode, chain } = session.network;

  return (
    <FlowLayout
      steps={
        <>
          <PortfolioBreadcrumb name={portfolio.name} />
          {portfolio.own && <RecordPendingTrade strategyId={portfolio.id} />}
        </>
      }
      aside={
        <AgentWorkspace
          script={script}
          strategyId={portfolio.own ? portfolio.id : undefined}
        />
      }
      sources={
        portfolio.own && (
          <SourcesPanel
            strategyId={portfolio.id}
            idea={portfolio.brief}
            stocks={portfolio.holdings.map(({ symbol }) => symbol)}
          />
        )
      }
    >
      <PortfolioHeader
        portfolio={portfolio}
        current={current}
        mode={mode}
        chain={chain}
        actions={
          <>
            {portfolio.status === "live" && (
              <>
                <AddFundsDialog
                  portfolios={[portfolio]}
                  cap={findMaxWeight(rules) ?? 1}
                />
                <SellDialog portfolio={portfolio} pickable mode={mode} />
              </>
            )}
            {portfolio.own && (
              <StrategyManage
                id={portfolio.id}
                name={portfolio.name}
                status={portfolio.status}
                stocks={portfolio.holdings.length}
                value={(computePortfolioValue(portfolio) ?? 0) - portfolio.cash}
                cash={portfolio.cash}
                isWallet={portfolio.trading === "wallet"}
              />
            )}
          </>
        }
      />
      <PriceWarnings portfolios={[portfolio]} />
      {portfolio.own && (
        <Versions
          kind="rules"
          strategyId={portfolio.id}
          isTrading={portfolio.status !== "draft"}
        />
      )}
      {children}
      {/* Research asked for in the chat of a strategy that is already running */}
      {portfolio.own && <StrategyNotebook strategyId={portfolio.id} />}
    </FlowLayout>
  );
}
