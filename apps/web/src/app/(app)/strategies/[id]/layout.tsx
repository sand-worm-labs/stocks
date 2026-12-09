import { type ReactNode, Suspense } from "react";

import { PortfolioShell } from "@/components/PortfolioDetail/PortfolioShell";
import { PortfolioSkeleton } from "@/components/Skeleton/PortfolioSkeleton";
import { getPortfolio } from "@/lib/portfolios/source";

type StrategyLayoutProps = {
  params: Promise<{ id: string }>;
  children: ReactNode;
};

// A strategy that trades or has closed keeps its header, tabs and chat on screen from one of its pages to the next: only what is under
// the tabs changes. One being made has the studio, which its pages draw themselves.
export default function StrategyLayout({
  params,
  children,
}: StrategyLayoutProps) {
  return (
    <Suspense fallback={<PortfolioSkeleton />}>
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
