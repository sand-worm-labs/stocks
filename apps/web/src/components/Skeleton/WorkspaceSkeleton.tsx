import { Skeleton } from "./Skeleton";

// The studio's three panels, empty, so the page doesn't change shape when it arrives
export function WorkspaceSkeleton() {
  return (
    <div
      data-workspace
      className="flex h-[calc(100dvh-4.75rem)] min-h-[28rem] flex-col gap-2"
    >
      <Skeleton className="mx-3 my-3 h-7 w-56 flex-none" />
      <div className="flex min-h-0 flex-1 gap-4">
        <Skeleton className="flex-[0.7] rounded-3xl max-xl:w-14 max-xl:flex-none max-lg:hidden" />
        <Skeleton className="flex-[1.85] rounded-3xl" />
        <Skeleton className="flex-1 rounded-3xl max-lg:hidden" />
      </div>
    </div>
  );
}
