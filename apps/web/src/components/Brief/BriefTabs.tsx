"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { displayFont } from "@/config/fonts";
import { routeHref } from "@/config/routes";
import { cn } from "@/lib/utils";

export type BriefTab = "brief" | "stockPicker";

const TABS: { tab: BriefTab; label: string; title: string }[] = [
  {
    tab: "brief",
    label: "Describe it",
    title: "Describe your stock trading strategy",
  },
  {
    tab: "stockPicker",
    label: "Stocks or a category",
    title: "What do you want to build around?",
  },
];

type BriefTabsProps = {
  mascot: ReactNode;
  panels: Record<BriefTab, ReactNode>;
};

const getHref = (tab: BriefTab) => routeHref(tab) ?? "/";

// Next keeps its router in step with an address set this way, so `usePathname` follows it and the tab changes without a request
const switchTo = (tab: BriefTab) =>
  window.history.pushState(null, "", getHref(tab));

type BriefTabLinkProps = {
  tab: BriefTab;
  className?: string;
  ariaCurrent?: boolean;
  children: ReactNode;
};

/// A link to one of the tabs that switches in place. It is still a real link, so it can be opened in a new tab.
export function BriefTabLink({
  tab,
  className,
  ariaCurrent,
  children,
}: BriefTabLinkProps) {
  return (
    <a
      href={getHref(tab)}
      aria-current={ariaCurrent ? "page" : undefined}
      onClick={event => {
        // A click meant for a new tab or window is left to the browser
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.button !== 0
        )
          return;
        event.preventDefault();
        switchTo(tab);
      }}
      className={className}
    >
      {children}
    </a>
  );
}

// The two ways to start a strategy, both drawn once and switched in place. Each tab is still its own address, so a link or the back button
// opens the right one, but switching only changes the address: nothing is fetched again and what was typed in the other tab is kept.
export function BriefTabs({ mascot, panels }: BriefTabsProps) {
  const pathname = usePathname();
  const current: BriefTab =
    pathname === getHref("stockPicker") ? "stockPicker" : "brief";
  const title = TABS.find(({ tab }) => tab === current)?.title;

  return (
    <div className="group/start flex flex-col gap-6">
      <div className="flex flex-col items-center gap-6 pt-4">
        {/* The list on the other tab needs the height, so that its way on is on screen without scrolling */}
        <div className={cn(current !== "brief" && "hidden")}>{mascot}</div>
        {/* Sized to the panel it is in, not the window. The page's heading is the strategy's name above. */}
        <h2
          key={current}
          className={cn(
            displayFont.className,
            "animate-fade-up text-center text-[40px] leading-[44px] font-normal tracking-tight text-balance [-webkit-text-stroke:1px_currentColor] @3xl:text-[56px] @3xl:leading-[60px] @3xl:[-webkit-text-stroke:1.5px_currentColor]"
          )}
        >
          {title}
        </h2>
      </div>

      <nav
        data-tour="start-tabs"
        aria-label="How to start"
        className="border-border-secondary dark:border-border-tertiary flex gap-1 self-center rounded-full border p-1"
      >
        {TABS.map(({ tab, label }) => (
          <BriefTabLink
            key={tab}
            tab={tab}
            ariaCurrent={tab === current}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
              tab === current
                ? "bg-base-400 text-primary-foreground dark:bg-white dark:text-black"
                : "text-ink-400 hover:text-ink-100"
            )}
          >
            {label}
          </BriefTabLink>
        ))}
      </nav>

      {/* Both stay mounted, so switching back finds them as they were. Showing one again replays its fade. */}
      {TABS.map(({ tab }) => (
        <div
          key={tab}
          className={cn(
            "flex flex-col gap-6",
            tab === current ? "animate-fade-up" : "hidden"
          )}
        >
          {panels[tab]}
        </div>
      ))}
    </div>
  );
}
