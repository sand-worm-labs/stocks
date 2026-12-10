"use client";

import { usePathname } from "next/navigation";

import { Card } from "@/components/ui/card";
import { findPortfolioTab } from "@/lib/portfolios/tab";

import { Skeleton, SkeletonText } from "./Skeleton";

function BlockSkeleton({ height }: { height: number }) {
  return (
    <Card className="flex flex-col gap-3 p-5" style={{ height }}>
      <SkeletonText lineHeight={28} className="w-48" />
      <Skeleton className="min-h-0 w-full flex-1 rounded-xl" />
    </Card>
  );
}

// What is in the studio while one of the strategy's pages loads: the header and chat beside it stay on screen
export function PortfolioContentSkeleton() {
  const tab = findPortfolioTab(usePathname() ?? "");

  return (
    <div className="flex flex-col gap-4">
      {tab === "overview" ? (
        <>
          <BlockSkeleton height={248} />
          <BlockSkeleton height={412} />
          <BlockSkeleton height={329} />
          <BlockSkeleton height={308} />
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
