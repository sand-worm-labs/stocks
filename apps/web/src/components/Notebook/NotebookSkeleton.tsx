import { Skeleton, SkeletonText } from "@/components/Skeleton/Skeleton";

const CELLS = ["w-3/4", "w-1/2"];

// The shape of the cells the agent is still writing: a pill saying what each is, then its card
export function NotebookSkeleton() {
  return (
    <div
      role="status"
      aria-label="Research on its way"
      className="flex flex-col gap-4"
    >
      {CELLS.map(width => (
        <div key={width} className="flex flex-col gap-2">
          <Skeleton className="h-6 w-24 rounded-md" />
          <div className="border-border-secondary dark:border-border-tertiary flex flex-col gap-1 rounded-2xl border p-4">
            <SkeletonText className="w-full" />
            <SkeletonText className={width} />
          </div>
        </div>
      ))}
    </div>
  );
}
