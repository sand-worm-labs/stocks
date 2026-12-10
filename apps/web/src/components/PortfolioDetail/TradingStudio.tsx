"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";

import { StockList } from "@/components/Research/StockList";
import { PortfolioContentSkeleton } from "@/components/Skeleton/PortfolioSkeleton";
import {
  type StudioSection,
  StudioTabs,
} from "@/components/Workspace/StudioTabs";
import { routeHref, type RouteId } from "@/config/routes";
import { STUDIO_SECTION, TRADING_SECTION } from "@/constants/studio";
import { formatCount } from "@/lib/format";
import { findPortfolioTab } from "@/lib/portfolios/tab";
import type { PortfolioTab } from "@/types/ui";

// The sections that are pages of their own, so each can be linked to and is read when it is opened
const PAGES: Record<PortfolioTab, { section: object; route: RouteId }> = {
  overview: { section: TRADING_SECTION.overview, route: "portfolio" },
  rules: { section: STUDIO_SECTION.rules, route: "rules" },
  report: { section: STUDIO_SECTION.report, route: "report" },
  activity: { section: TRADING_SECTION.activity, route: "portfolioActivity" },
};

const isPage = (id: string): id is PortfolioTab => id in PAGES;

type TradingStudioProps = {
  strategyId: string;
  symbols: string[];
  // Only a strategy the person made has these kept for it
  research?: ReactNode;
  backtest?: ReactNode;
  sources?: ReactNode;
  // The page the address is on
  children: ReactNode;
};

/// The studio of a strategy that trades or has closed: the same tiles as while it was made, with how it is doing and what it did
export function TradingStudio({
  strategyId,
  symbols,
  research,
  backtest,
  sources,
  children,
}: TradingStudioProps) {
  const router = useRouter();
  const page = findPortfolioTab(usePathname() ?? "");
  // What is open instead of the address's own page: another section, or none for the tiles
  const [picked, setPicked] = useState<string | null>();
  const [seenPage, setSeenPage] = useState(page);
  if (page !== seenPage) {
    setSeenPage(page);
    setPicked(undefined);
  }

  const open = (id: string | null) => {
    if (id === page) return setPicked(undefined);
    setPicked(id);
    if (!id || !isPage(id)) return;
    const href = routeHref(PAGES[id].route, undefined, strategyId);
    if (href) router.push(href);
  };

  const toPage = (id: PortfolioTab) => ({
    ...(PAGES[id].section as Omit<StudioSection, "content">), // each is one of the constants above
    content:
      id === page ? (
        <div className="@container flex flex-col gap-4">{children}</div>
      ) : (
        <PortfolioContentSkeleton />
      ),
  });

  const sections: StudioSection[] = [toPage("overview"), toPage("rules")];
  if (research)
    sections.push({ ...STUDIO_SECTION.research, content: research });
  if (backtest)
    sections.push({ ...STUDIO_SECTION.backtest, content: backtest });
  sections.push(toPage("report"), toPage("activity"));
  if (symbols.length)
    sections.push({
      ...STUDIO_SECTION.stocks,
      made: {
        title: STUDIO_SECTION.stocks.label,
        detail: formatCount(symbols.length, "stock"),
      },
      content: <StockList symbols={symbols} />,
    });
  if (sources) sections.push({ ...STUDIO_SECTION.sources, content: sources });

  return (
    <StudioTabs
      sections={sections}
      current={picked === undefined ? page : picked}
      onChange={open}
    />
  );
}
