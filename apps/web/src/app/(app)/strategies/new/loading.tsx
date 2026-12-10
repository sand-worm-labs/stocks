import { SkeletonShell } from "@/components/Skeleton/SkeletonShell";
import { WorkspaceSkeleton } from "@/components/Skeleton/WorkspaceSkeleton";

export default function Loading() {
  return (
    <SkeletonShell>
      <WorkspaceSkeleton />
    </SkeletonShell>
  );
}
