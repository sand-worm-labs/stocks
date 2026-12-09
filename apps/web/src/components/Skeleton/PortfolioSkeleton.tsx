"use client";

import { useParams, usePathname } from "next/navigation";

import { BackLink } from "@/components/BackLink/BackLink";
import { PortfolioTabs } from "@/components/PortfolioDetail/PortfolioTabs";
import { Card } from "@/components/ui/card";
import { TAB } from "@/constants/tabs";
import { cn } from "@/lib/utils";

import type { PortfolioTab } from "@/types/ui";
import { Skeleton, SkeletonText } from "./Skeleton";

// The tabs a trading strategy shows in its page, after the links to its other pages
const PAGE_TABS = ["Research", "Backtest", "Sources", "Chat"];

function findTab(pathname: string): PortfolioTab {
  if (pathname.endsWith("/rules")) return "rules";
  if (pathname.endsWith("/activity")) return "activity";
  if (pathname.endsWith("/report")) return "report";
  return "overview";
}

function BlockSkeleton({ height }: { height: number }) {
  return (
    <Card className="flex flex-col gap-3 p-5" style={{ height }}>
      <SkeletonText lineHeight={28} className="w-48" />
      <Skeleton className="min-h-0 w-full flex-1 rounded-xl" />
    </Card>
  );
}

export function PortfolioSkeleton() {
  const { id } = useParams<{ id: string }>();
  const tab = findTab(usePathname() ?? "");

  return (
    <div className="flex flex-col gap-6">
      <BackLink route="portfolios" />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          <Skeleton className="size-14 flex-none rounded-2xl" />
          <div className="flex flex-col gap-1.5">
            <SkeletonText lineHeight={40} className="w-64 max-w-full" />
            <SkeletonText lineHeight={20} className="w-80 max-w-full" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-28 rounded-full" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>
      </header>
      {/* Every tab the page will have, so the row doesn't change when it arrives */}
      <div className="border-border-secondary dark:border-border-tertiary -mx-4 flex flex-none gap-1 overflow-x-auto border-b px-4 md:mx-0 md:px-0">
        <div data-shown="true" className="group/links flex gap-1">
          <PortfolioTabs portfolioId={id} current={tab} />
        </div>
        {PAGE_TABS.map(label => (
          <span
            key={label}
            className={cn(TAB, "text-ink-400 border-transparent")}
          >
            {label}
          </span>
        ))}
      </div>
      <div className="flex flex-col gap-4">
        {tab === "overview" ? (
          <>
            <BlockSkeleton height={248} />
            <BlockSkeleton height={412} />
            <BlockSkeleton height={329} />
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
              <BlockSkeleton height={308} />
              <BlockSkeleton height={308} />
            </div>
          </>
        ) : (
          <>
            <BlockSkeleton height={300} />
            <BlockSkeleton height={420} />
          </>
        )}
      </div>
    </div>
  );
}
