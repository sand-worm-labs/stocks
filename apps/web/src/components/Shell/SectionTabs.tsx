"use client";

import { AppLink } from "@/components/AppLink/AppLink";
import { ROUTES } from "@/config/routes";
import { HEADER_TABS } from "@/constants/navigation";
import { useCurrentTab } from "@/hooks/use-current-tab";
import { cn } from "@/lib/utils";
import { listItemHoverClassName } from "@/styles/interactive";

export function SectionTabs() {
  const current = useCurrentTab(HEADER_TABS);

  return (
    <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
      {HEADER_TABS.map(route => {
        const isCurrent = route === current;

        return (
          <AppLink
            key={route}
            route={route}
            isCurrent={isCurrent}
            tour={`nav-${route}`}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 px-3 text-sm font-normal whitespace-nowrap",
              isCurrent
                ? "border-hover-border bg-hover-bg text-ink-100 rounded-[10px] border dark:border-transparent"
                : cn(listItemHoverClassName, "text-ink-200 hover:text-ink-100")
            )}
          >
            {ROUTES[route].label}
          </AppLink>
        );
      })}
    </nav>
  );
}
