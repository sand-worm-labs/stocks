import type { ReactNode } from "react";

import { AgentWorkspace } from "@/components/Agent/AgentWorkspace";
import { StrategyNotebook } from "@/components/Notebook/StrategyNotebook";
import { ResearchResultView } from "@/components/Report/ResearchResultView";
import { StrategyManage } from "@/components/Strategy/StrategyManage";
import { PriceWarnings } from "@/components/Trading/PriceWarnings";
import { RecordPendingTrade } from "@/components/Trading/RecordPendingTrade";
import { Versions } from "@/components/Versions/Versions";
import { NotebookLayout } from "@/components/Workspace/NotebookLayout";
import { SourcesPanel } from "@/components/Workspace/SourcesPanel";
import { getLiveScript } from "@/lib/agent/source";
import { computePortfolioValue } from "@/lib/portfolios/portfolio";
import { findMaxWeight } from "@/lib/rules/readings";
import { getRules } from "@/lib/rules/source";
import { getSession } from "@/lib/session/source";
import { getOwnStrategy } from "@/lib/strategies/source";
import type { Portfolio } from "@/types/portfolios";

import { AddFundsDialog } from "./AddFundsDialog";
import { PortfolioHeading } from "./PortfolioHeading";
import { SellDialog } from "./SellDialog";
import { TradingStudio } from "./TradingStudio";

// Drawn once by the strategy's layout, so its header, chat and studio stay on screen while one of its pages loads inside the studio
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
  const { mode } = session.network;
  const strategyId = portfolio.own ? portfolio.id : undefined;

  const menu = portfolio.own && (
    <StrategyManage
      id={portfolio.id}
      name={portfolio.name}
      status={portfolio.status}
      stocks={portfolio.holdings.length}
      value={(computePortfolioValue(portfolio) ?? 0) - portfolio.cash}
      cash={portfolio.cash}
      isWallet={portfolio.trading === "wallet"}
      isIconOnly
    />
  );

  const actions = (
    <>
      {strategyId && <RecordPendingTrade strategyId={strategyId} />}
      {portfolio.status === "live" && (
        <>
          <AddFundsDialog
            portfolios={[portfolio]}
            cap={findMaxWeight(rules) ?? 1}
            className="flex-1"
          />
          <SellDialog
            portfolio={portfolio}
            pickable
            mode={mode}
            className="flex-1"
          />
        </>
      )}
    </>
  );

  const backtest =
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
    ));

  // The same workspace a strategy is made in, so every one is switched between the same way
  return (
    <NotebookLayout
      heading={
        <PortfolioHeading portfolio={portfolio} mode={mode} menu={menu} />
      }
      actions={actions}
      chat={<AgentWorkspace script={script} strategyId={strategyId} />}
      studio={
        <TradingStudio
          strategyId={portfolio.id}
          symbols={portfolio.holdings.map(({ symbol }) => symbol)}
          research={
            strategyId && (
              <StrategyNotebook
                strategyId={strategyId}
                empty={
                  <p className="text-ink-400 py-10 text-center text-sm">
                    Nothing researched yet. Ask in the chat.
                  </p>
                }
              />
            )
          }
          backtest={backtest}
          sources={
            strategyId && (
              <SourcesPanel strategyId={strategyId} idea={portfolio.brief} />
            )
          }
        >
          <PriceWarnings portfolios={[portfolio]} />
          {children}
        </TradingStudio>
      }
    />
  );
}
