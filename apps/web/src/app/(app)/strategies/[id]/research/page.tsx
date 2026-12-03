import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AgentWorkspace } from "@/components/Agent/AgentWorkspace";
import { AppLink } from "@/components/AppLink/AppLink";
import { buttonVariants } from "@/components/Button/Button";
import { FlowLayout } from "@/components/Flow/FlowLayout";
import { PortfolioBreadcrumb } from "@/components/Flow/PortfolioBreadcrumb";
import { ResearchSection } from "@/components/Report/sections/ResearchSection";
import { Card } from "@/components/ui/card";
import { getResearchScript } from "@/lib/agent/source";
import { getPortfolio } from "@/lib/portfolios/source";
import { getReport } from "@/lib/report/source";

export const metadata: Metadata = { title: "Research" };

export default async function ResearchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [portfolio, report] = await Promise.all([
    getPortfolio(id),
    getReport(1, id),
  ]);
  if (!portfolio) notFound();

  const script = await getResearchScript(portfolio);

  return (
    <div className="flex flex-col gap-4">
      <PortfolioBreadcrumb name={portfolio.name} />
      <FlowLayout
        aside={
          <AgentWorkspace
            script={script}
            strategyId={portfolio.own ? portfolio.id : undefined}
          />
        }
      >
        <Card data-tour="research-progress" className="p-4 font-medium md:p-6">
          Researching…
        </Card>

        <header className="flex flex-col gap-1">
          <span className="text-ink-400 text-sm">
            Strategy results · {portfolio.name}
          </span>
          <h1 className="text-2xl font-medium md:text-[32px] md:leading-10">
            Writing the verdict…
          </h1>
          <p className="text-ink-400 text-sm">
            Writing… sections appear as they are ready
          </p>
        </header>

        <ResearchSection research={report.research} />

        <AppLink
          route="report"
          slug={portfolio.id}
          className={buttonVariants({
            intent: "outline",
            size: "compact",
            className: "self-start",
          })}
        >
          Skip to the results
        </AppLink>
      </FlowLayout>
    </div>
  );
}
