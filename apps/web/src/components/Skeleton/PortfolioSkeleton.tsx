"use client";

import { useParams, usePathname } from "next/navigation";

import { BackLink } from "@/components/BackLink/BackLink";
import { PortfolioTabs } from "@/components/PortfolioDetail/PortfolioTabs";
import { Card } from "@/components/ui/card";
import { TAB } from "@/constants/tabs";
import { findPortfolioTab } from "@/lib/portfolios/tab";
import { cn } from "@/lib/utils";

import { Skeleton, SkeletonText } from "./Skeleton";

// The tabs a trading strategy shows in its page, after the links to its other pages
const PAGE_TABS = ["Research", "Backtest", "Sources", "Chat"];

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

  return (
    <div className="flex flex-col gap-6">
      <BackLink route="portfolios" />
      {/* Laid out as PortfolioHeader is, on a phone and from a tablet up */}
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="grid min-w-0 grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3 md:gap-x-4 md:gap-y-1.5">
          <Skeleton className="size-12 flex-none rounded-2xl md:row-span-2 md:size-14" />
          <SkeletonText
            lineHeight={32}
            className="w-64 max-w-full md:min-h-10"
          />
          <SkeletonText
            lineHeight={20}
            className="col-span-2 w-80 max-w-full md:col-span-1"
          />
        </div>
        <div className="flex w-full flex-none gap-2 md:w-auto">
          <Skeleton className="h-10 flex-1 rounded-full md:w-28 md:flex-none" />
          <Skeleton className="h-10 flex-1 rounded-full md:w-24 md:flex-none" />
        </div>
      </header>
      {/* Every tab the page will have, so the row doesn't change when it arrives */}
      <div className="border-border-secondary dark:border-border-tertiary -mx-4 flex flex-none gap-1 overflow-x-auto border-b px-4 md:mx-0 md:px-0">
        <div data-shown="true" className="group/links flex gap-1">
          <PortfolioTabs portfolioId={id} />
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
      <PortfolioContentSkeleton />
    </div>
  );
}

// What is under the tabs while one of the strategy's pages loads: the header and tabs above it stay on screen
export function PortfolioContentSkeleton() {
  const tab = findPortfolioTab(usePathname() ?? "");

  return (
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
  );
}
