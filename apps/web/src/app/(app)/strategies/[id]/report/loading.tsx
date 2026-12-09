import { PortfolioContentSkeleton } from "@/components/Skeleton/PortfolioSkeleton";
import { SkeletonShell } from "@/components/Skeleton/SkeletonShell";

// Under the tabs only: the strategy's layout keeps its header and tabs on screen while the page loads
export default function Loading() {
  return (
    <SkeletonShell>
      <PortfolioContentSkeleton />
    </SkeletonShell>
  );
}
