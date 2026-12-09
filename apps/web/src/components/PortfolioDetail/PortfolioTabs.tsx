"use client";

import { usePathname } from "next/navigation";

import { AppLink } from "@/components/AppLink/AppLink";

import type { RouteId } from "@/config/routes";
import { TAB } from "@/constants/tabs";
import { findPortfolioTab } from "@/lib/portfolios/tab";
import { cn } from "@/lib/utils";
import type { PortfolioTab } from "@/types/ui";

const TABS: { id: PortfolioTab | "report"; route: RouteId; label: string }[] = [
  { id: "overview", route: "portfolio", label: "Overview" },
  { id: "rules", route: "rules", label: "Rules" },
  { id: "activity", route: "portfolioActivity", label: "Activity" },
  { id: "report", route: "report", label: "Results" },
];

// The open page is read from the address, so the row can stay on screen while the next page loads
export function PortfolioTabs({ portfolioId }: { portfolioId: string }) {
  const current = findPortfolioTab(usePathname() ?? "");
  // In the row with Sources and Chat. The current page looks chosen only while the page, not one of those, is shown.
  return (
    <nav aria-label="Strategy pages" className="flex gap-1">
      {TABS.map(({ id, route, label }) => (
        <AppLink
          key={id}
          route={route}
          slug={portfolioId}
          isCurrent={id === current}
          className={cn(
            TAB,
            "text-ink-400 hover:text-ink-100 border-transparent",
            "group-data-[shown=true]/links:aria-[current=page]:border-ink-100 group-data-[shown=true]/links:aria-[current=page]:text-ink-100"
          )}
        >
          {label}
        </AppLink>
      ))}
    </nav>
  );
}
