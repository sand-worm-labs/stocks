import type { ReactNode } from "react";

import { AgentWorkspace } from "@/components/Agent/AgentWorkspace";
import { BackLink } from "@/components/BackLink/BackLink";
import { PageTabs } from "@/components/Flow/PageTabs";
import { StrategyNotebook } from "@/components/Notebook/StrategyNotebook";
import { ResearchResultView } from "@/components/Report/ResearchResultView";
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
import { getOwnStrategy } from "@/lib/strategies/source";
import type { Portfolio } from "@/types/portfolios";

import { AddFundsDialog } from "./AddFundsDialog";
import { PortfolioHeader } from "./PortfolioHeader";
import { PortfolioTabs } from "./PortfolioTabs";
import { SellDialog } from "./SellDialog";

// Drawn once by the strategy's layout, so its header, tabs and chat stay on screen while one of its pages loads under them
export async function PortfolioShell({
  portfolio,
  children,
}: {
  portfolio: Portfolio;
  children: ReactNode;
}) {
  const [session, { rules }, script, own] = await Promise.all([
    getSession(),
    getRules(portfolio),
    getLiveScript(portfolio),
    getOwnStrategy(portfolio.id),
  ]);
  const result = own?.research?.result;
  const { mode, chain } = session.network;

  // A strategy that is trading or closed is read as a market is: a header, then tabs, the chat one of them. The studio is for making one.
  return (
    <PageTabs
      // As on a market's page: the way back, then what the strategy is and what can be done with it, above the tabs so every tab has it
      title={
        <div className="flex flex-col gap-6">
          <BackLink route="portfolios" />
          {portfolio.own && <RecordPendingTrade strategyId={portfolio.id} />}
          <PortfolioHeader
            portfolio={portfolio}
            mode={mode}
            chain={chain}
            actions={
              <>
                {portfolio.status === "live" && (
                  <>
                    {/* On a phone the two share the row's width, beside Manage */}
                    <AddFundsDialog
                      portfolios={[portfolio]}
                      cap={findMaxWeight(rules) ?? 1}
                      className="flex-1 md:flex-none"
                    />
                    <SellDialog
                      portfolio={portfolio}
                      pickable
                      mode={mode}
                      className="flex-1 md:flex-none"
                    />
                  </>
                )}
                {portfolio.own && (
                  <StrategyManage
                    id={portfolio.id}
                    name={portfolio.name}
                    status={portfolio.status}
                    stocks={portfolio.holdings.length}
                    value={
                      (computePortfolioValue(portfolio) ?? 0) - portfolio.cash
                    }
                    cash={portfolio.cash}
                    isWallet={portfolio.trading === "wallet"}
                  />
                )}
              </>
            }
          />
        </div>
      }
      chat={
        <AgentWorkspace
          script={script}
          strategyId={portfolio.own ? portfolio.id : undefined}
        />
      }
      links={<PortfolioTabs portfolioId={portfolio.id} />}
      research={
        portfolio.own && (
          <StrategyNotebook
            strategyId={portfolio.id}
            empty={
              <p className="text-ink-400 py-10 text-center text-sm">
                Nothing researched yet. Ask in the chat.
              </p>
            }
          />
        )
      }
      backtest={
        own &&
        (result ? (
          <Versions strategyId={own.id} kind="backtest" amount={own.budget}>
            <ResearchResultView
              result={result}
              amount={own.budget}
              show="backtest"
            />
          </Versions>
        ) : (
          <p className="text-ink-400 py-10 text-center text-sm">
            It was bought without a backtest.
          </p>
        ))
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
      <PriceWarnings portfolios={[portfolio]} />
      {children}
    </PageTabs>
  );
}
