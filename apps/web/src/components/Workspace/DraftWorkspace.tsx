import { AgentWorkspace } from "@/components/Agent/AgentWorkspace";
import { ReviewAndBuy } from "@/components/Buy/ReviewAndBuy";
import { PortfolioBreadcrumb } from "@/components/Flow/PortfolioBreadcrumb";
import { ReportColumn } from "@/components/Flow/ReportColumn";
import { MetricTiles } from "@/components/Report/MetricTiles";
import { ReportActions } from "@/components/Report/ReportActions";
import { ReportDocument } from "@/components/Report/ReportDocument";
import { ReportHeader } from "@/components/Report/ReportHeader";
import { VerdictPill } from "@/components/Report/VerdictPill";
import { ConfirmedRules } from "@/components/Rules/ConfirmedRules";
import { RuleEditor } from "@/components/Rules/RuleEditor";
import { RulesWatcher } from "@/components/Rules/RulesWatcher";
import { RulesList } from "@/components/Rules/RulesList";
import { RevisionNotice } from "@/components/Strategy/RevisionNotice";
import { Card } from "@/components/ui/card";
import { RESEARCH_ACTIONS, RULES_ACTIONS } from "@/constants/research";
import {
  getLiveResearchScript,
  getReportScript,
  getResearchScript,
  getResultScript,
  getRulesScript,
} from "@/lib/agent/source";
import { getOrders, getReport } from "@/lib/report/source";
import { hasBudget } from "@/lib/rules/edit";
import { exitsFirst, readRules } from "@/lib/rules/readings";
import { getRules } from "@/lib/rules/source";
import { checkRules } from "@/lib/rules/spec";
import { getSession } from "@/lib/session/source";
import { symbolsIn } from "@/lib/strategy/edit";
import { getOwnStrategy } from "@/lib/strategies/source";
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
  // A purchase nobody has asked to research gets one card, not the rules and report: there are no results to show for it
  // A bare order to buy has no summary: there was no goal or horizon to read
  const isPlainPurchase = own?.summary.length === 0 || own?.stage === "ready";
  if (own && !own.research && isPlainPurchase)
    return <QuickBuyWorkspace portfolio={portfolio} own={own} />;
  const real = Boolean(own);
  // Only a strategy the person made has a conversation kept for it
  const strategyId = real ? portfolio.id : undefined;
  const { rules } = rulesData;
  const strategy = own?.strategy ?? (await getStrategy(portfolio));
  // As the editor reads them, so a confirmed rule looks as it did when it was set
  const readings = exitsFirst(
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

  return (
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
        ready: <AgentWorkspace script={reportScript} strategyId={strategyId} />,
      }}
      breadcrumb={<PortfolioBreadcrumb name={portfolio.name} />}
      notice={own?.basedOn && <RevisionNotice basedOn={own.basedOn} />}
      name={portfolio.name}
      brief={portfolio.brief}
      hasBudget={!own || portfolio.stage !== "rules" || hasBudget(own.rules)}
      hasStocks={
        !own ||
        portfolio.stage !== "rules" ||
        symbolsIn(own.strategy).length > 0
      }
      rules={
        own && portfolio.stage === "rules" ? (
          <div>
            <RulesWatcher
              id={portfolio.id}
              rules={own.rules}
              summary={own.summary}
            />
            <RuleEditor
              id={portfolio.id}
              portfolio={portfolio}
              strategy={own.strategy}
              initial={own.rules}
            />
          </div>
        ) : (
          <Card>
            <RulesList rules={rules} />
          </Card>
        )
      }
      confirmedRules={
        <ConfirmedRules
          strategy={strategy}
          readings={readings}
          // A draft hasn't traded, so its rules can still be changed
          editor={
            own && (
              <RuleEditor
                id={portfolio.id}
                portfolio={portfolio}
                strategy={own.strategy}
                initial={own.rules}
                discardsResearch
              />
            )
          }
        />
      }
      plan={report.plan}
      verdict={
        result?.verdict ? (
          <span className="text-sm font-medium">{result.verdict.label}</span>
        ) : (
          <VerdictPill verdict={report.verdict} />
        )
      }
      report={
        result && own ? (
          <ReportDocument
            id={own.id}
            name={own.name}
            brief={own.brief}
            result={result}
            amount={own.budget}
            preparedAt={
              own.events.find(({ kind }) => kind === "ready")?.at ??
              own.updatedAt
            }
            actions={<ReportActions strategyId={own.id} name={own.name} />}
          />
        ) : (
          // One element, not a fragment: a fragment of several children comes across to the client as a list with no keys
          <div className="flex flex-col gap-4">
            <ReportHeader
              report={report}
              eyebrow={`Strategy results · ${portfolio.name}`}
            />
            <MetricTiles metrics={report.metrics} />
            <ReportColumn report={report} portfolioId={portfolio.id} />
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
  );
}
