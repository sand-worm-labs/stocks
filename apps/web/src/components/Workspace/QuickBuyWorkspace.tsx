import { AgentWorkspace } from "@/components/Agent/AgentWorkspace";
import { QuickBuy } from "@/components/Buy/QuickBuy";
import { FlowLayout } from "@/components/Flow/FlowLayout";
import { PortfolioBreadcrumb } from "@/components/Flow/PortfolioBreadcrumb";
import { RuleEditor } from "@/components/Rules/RuleEditor";
import { getRulesScript } from "@/lib/agent/source";
import { getRules } from "@/lib/rules/source";
import { getSession } from "@/lib/session/source";
import { listStrategySymbols } from "@/lib/strategy/edit";
import type { Portfolio } from "@/types/portfolios";
import type { StrategyRecord } from "@/types/store";

import { EditableName } from "./EditableName";
import { SourcesPanel } from "./SourcesPanel";

type QuickBuyWorkspaceProps = { portfolio: Portfolio; own: StrategyRecord };

// A strategy that is only a purchase: no steps to go through, just the buy and the agent beside it
export async function QuickBuyWorkspace({
  portfolio,
  own,
}: QuickBuyWorkspaceProps) {
  const [rules, session] = await Promise.all([
    getRules(portfolio),
    getSession(),
  ]);
  const script = await getRulesScript(portfolio, rules);

  return (
    <FlowLayout
      aside={<AgentWorkspace script={script} strategyId={portfolio.id} />}
    >
      <div className="flex flex-col gap-6">
        <PortfolioBreadcrumb name={portfolio.name} />
        <EditableName id={portfolio.id} name={portfolio.name} />
        <QuickBuy
          id={portfolio.id}
          symbols={listStrategySymbols(own.strategy)}
          orders={own.stage === "ready" ? own.orders : undefined}
          network={session.network}
        />
        <details>
          <summary className="text-ink-400 hover:text-ink-100 cursor-pointer text-sm font-medium">
            Add rules (optional)
          </summary>
          <div className="pt-3">
            <RuleEditor
              id={portfolio.id}
              portfolio={portfolio}
              strategy={own.strategy}
              initial={own.rules}
            />
          </div>
        </details>
        <details>
          <summary className="text-ink-400 hover:text-ink-100 cursor-pointer text-sm font-medium">
            Stocks and sources
          </summary>
          <div className="pt-3">
            <SourcesPanel
              strategyId={portfolio.id}
              idea={portfolio.brief}
              stocks={listStrategySymbols(own.strategy)}
            />
          </div>
        </details>
      </div>
    </FlowLayout>
  );
}
