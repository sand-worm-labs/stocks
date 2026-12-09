import { AgentWorkspace } from "@/components/Agent/AgentWorkspace";
import { ReviewAndBuy } from "@/components/Buy/ReviewAndBuy";
import { ReportColumn } from "@/components/Flow/ReportColumn";
import { MetricTiles } from "@/components/Report/MetricTiles";
import { ReportHeader } from "@/components/Report/ReportHeader";
import { ReportSummary } from "@/components/Report/ReportSummary";
import { ResearchResultView } from "@/components/Report/ResearchResultView";
import { VerdictPill } from "@/components/Report/VerdictPill";
import { SavedSources } from "@/components/Research/SavedSources";
import { ConfirmedRules } from "@/components/Rules/ConfirmedRules";
import { RuleEditor } from "@/components/Rules/RuleEditor";
import { RulesList } from "@/components/Rules/RulesList";
import { RulesWatcher } from "@/components/Rules/RulesWatcher";
import { RevisionNotice } from "@/components/Strategy/RevisionNotice";
import { Card } from "@/components/ui/card";
import { Versions } from "@/components/Versions/Versions";
import {
  REPORT_ACTIONS,
  RESEARCH_ACTIONS,
  RULES_ACTIONS,
} from "@/constants/research";
import {
  getLiveResearchScript,
  getReportScript,
  getResearchScript,
  getResultScript,
  getRulesScript,
} from "@/lib/agent/source";
import { toSavedSources } from "@/lib/notebook/sources";
import { getOrders, getReport } from "@/lib/report/source";
import { hasBudget } from "@/lib/rules/edit";
import { readRules, sortExitsFirst } from "@/lib/rules/readings";
import { getRules } from "@/lib/rules/source";
import { checkRules } from "@/lib/rules/spec";
import { getSession } from "@/lib/session/source";
import { getOwnStrategy } from "@/lib/strategies/source";
import { listStrategySymbols } from "@/lib/strategy/edit";
import { getStrategy } from "@/lib/strategy/source";
import type { Portfolio } from "@/types/portfolios";

import { ModelWorkspace } from "./ModelWorkspace";
import { QuickBuyWorkspace } from "./QuickBuyWorkspace";

export async function DraftWorkspace({ portfolio }: { portfolio: Portfolio }) {
  const [rulesData, report, orders, session, own] = await Promise.all([
    getRules(portfolio),
    getReport(1, portfolio.id),
    getOrders(1, portfolio.id),
    getSession(),
    getOwnStrategy(portfolio.id),
  ]);
  // A bare order to buy gets one card, not the rules and report: it has no summary, as there was no goal or horizon to read. A strategy
  // bought without a backtest keeps its page, and buys through the same window as one that was backtested.
  const isPlainPurchase = own?.summary.length === 0;
  if (own && !own.research && isPlainPurchase)
    return <QuickBuyWorkspace portfolio={portfolio} own={own} />;
  const real = Boolean(own);
  // Only a strategy the person made has a conversation kept for it
  const strategyId = real ? portfolio.id : undefined;
  const { rules } = rulesData;
  const strategy = own?.strategy ?? (await getStrategy(portfolio));
  // As the editor reads them, so a confirmed rule looks as it did when it was set
  const readings = sortExitsFirst(
    own ? checkRules(portfolio, own.rules, []) : readRules(portfolio, rules, [])
  );
  // What real research found, when there is any; until then the stand-in's template report is what is shown, and says so
  const result = own?.research?.result;
  const run = own?.research;
  const [rulesScript, researchScript, reportScript] = await Promise.all([
    getRulesScript(portfolio, rulesData),
    run?.mode === "waiting"
      ? getLiveResearchScript(portfolio, run)
      : getResearchScript(portfolio),
    result ? getResultScript(portfolio, result) : getReportScript(portfolio),
  ]);

  // A strategy of the person's own that hasn't traded can have its rules changed at any step, backtested or not
  const editor = own && (
    <div>
      <RulesWatcher id={portfolio.id} rules={own.rules} summary={own.summary} />
      <RuleEditor
        id={portfolio.id}
        portfolio={portfolio}
        strategy={own.strategy}
        initial={own.rules}
      />
    </div>
  );

  return (
    <SavedSources sources={toSavedSources(result?.sources ?? [])}>
      <ModelWorkspace
        id={portfolio.id}
        real={real}
        hasResult={Boolean(result)}
        research={own?.research}
        // A strategy still being designed is drawn by the page as the design studio, never here
        stage={portfolio.stage === "designing" ? "rules" : portfolio.stage}
        agents={{
          rules: (
            <AgentWorkspace
              script={rulesScript}
              strategyId={strategyId}
              actions={RULES_ACTIONS}
            />
          ),
          researching: (
            <AgentWorkspace
              script={researchScript}
              strategyId={strategyId}
              actions={RESEARCH_ACTIONS}
            />
          ),
          ready: (
            <AgentWorkspace
              script={reportScript}
              strategyId={strategyId}
              actions={result && REPORT_ACTIONS}
            />
          ),
        }}
        notice={
          own && (
            // One element: the notice slot takes a single child
            <div className="flex flex-col gap-3">
              {own.basedOn && <RevisionNotice basedOn={own.basedOn} />}
              <Versions strategyId={own.id} kind="rules" isTrading={false} />
            </div>
          )
        }
        name={portfolio.name}
        brief={portfolio.brief}
        hasBudget={!own || portfolio.stage !== "rules" || hasBudget(own.rules)}
        hasStocks={
          !own ||
          portfolio.stage !== "rules" ||
          listStrategySymbols(own.strategy).length > 0
        }
        stocks={own ? listStrategySymbols(own.strategy) : []}
        rules={
          editor ?? (
            <Card>
              <RulesList rules={rules} />
            </Card>
          )
        }
        confirmedRules={
          editor ? (
            <div className="flex flex-col gap-3">
              <p className="text-ink-400 text-xs">
                Changing a rule starts a new version with its own backtest. This
                one is kept, with its research and report, under Versions.
              </p>
              {editor}
            </div>
          ) : (
            <ConfirmedRules strategy={strategy} readings={readings} />
          )
        }
        plan={report.plan}
        verdict={
          result?.verdict ? (
            <span className="text-sm font-medium">{result.verdict.label}</span>
          ) : (
            <VerdictPill verdict={report.verdict} />
          )
        }
        backtest={
          result &&
          own && (
            <Versions strategyId={own.id} kind="backtest" amount={own.budget}>
              <ResearchResultView
                result={result}
                amount={own.budget}
                show="backtest"
              />
            </Versions>
          )
        }
        report={
          result && own ? (
            <Versions strategyId={own.id} kind="report" amount={own.budget}>
              <ReportSummary id={own.id} result={result} amount={own.budget} />
            </Versions>
          ) : (
            // One element, not a fragment: a fragment of several children comes across to the client as a list with no keys
            <div className="flex flex-col gap-4">
              <ReportHeader
                report={report}
                eyebrow={`Strategy results · ${portfolio.name}`}
              />
              <MetricTiles metrics={report.metrics} />
              <ReportColumn report={report} />
            </div>
          )
        }
        buy={
          <ReviewAndBuy
            orders={orders}
            report={report}
            portfolioId={portfolio.id}
            network={session.network}
            demo={!real}
            research={result}
          />
        }
      />
    </SavedSources>
  );
}
