import { type ReactNode, Suspense } from "react";

import { PortfolioShell } from "@/components/PortfolioDetail/PortfolioShell";
import { WorkspaceSkeleton } from "@/components/Skeleton/WorkspaceSkeleton";
import { getPortfolio } from "@/lib/portfolios/source";

type StrategyLayoutProps = {
  params: Promise<{ id: string }>;
  children: ReactNode;
};

// A strategy that trades or has closed keeps its header, chat and studio on screen from one of its pages to the next: only what is open
// in the studio changes. One being made has a workspace too, which its pages draw themselves.
export default function StrategyLayout({
  params,
  children,
}: StrategyLayoutProps) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <StrategyFrame params={params}>{children}</StrategyFrame>
    </Suspense>
  );
}

async function StrategyFrame({ params, children }: StrategyLayoutProps) {
  const { id } = await params;
  const portfolio = await getPortfolio(id);
  const isTrading =
    portfolio?.status === "live" || portfolio?.status === "closed";
  if (!portfolio || !isTrading) return children;

  return <PortfolioShell portfolio={portfolio}>{children}</PortfolioShell>;
}
