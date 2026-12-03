import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import { Skeleton, SkeletonText } from "./Skeleton";

// How many parts the report has below its answer and four numbers, as drawn here. Each is a heading and a block the size of a chart or a table.
const PARTS = 5;

function PartSkeleton({ height }: { height: number }) {
  return (
    <section className="flex flex-col gap-3">
      <SkeletonText lineHeight={24} className="w-56 max-w-full" />
      <Skeleton className="w-full rounded-xl" style={{ height }} />
    </section>
  );
}

// What the report will be while the research is still running: the same bar, the same sheet of paper, the same parts in the same order, so
// when the real report arrives it takes this one's place and nothing below it moves.
export function ReportSkeleton({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="The report is being written"
      className={cn("flex flex-col gap-4", className)}
    >
      <Card className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-col gap-2">
          <SkeletonText lineHeight={22} className="w-72 max-w-full" />
          <SkeletonText lineHeight={22} className="w-24" />
        </div>
        <Skeleton className="h-11 w-32 rounded-full" />
      </Card>

      <div className="border-hover-border flex flex-col gap-8 rounded-3xl border bg-white p-5 md:p-10 dark:bg-white/5">
        <header className="border-border-secondary flex flex-col gap-5 border-b pb-8">
          <SkeletonText lineHeight={44} className="w-80 max-w-full" />
          <SkeletonText lineHeight={24} className="w-96 max-w-full" />
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <SkeletonText key={i} lineHeight={40} className="w-full" />
            ))}
          </div>
        </header>

        <div className="flex flex-col gap-4">
          <SkeletonText lineHeight={44} className="w-full max-w-xl" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
        </div>

        {Array.from({ length: PARTS }, (_, i) => (
          <PartSkeleton key={i} height={i % 2 === 0 ? 240 : 160} />
        ))}
      </div>
    </div>
  );
}
