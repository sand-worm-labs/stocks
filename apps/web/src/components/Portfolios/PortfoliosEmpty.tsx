import { StarterIdeas } from "@/components/Portfolios/StarterIdeas";
import { EmptyState } from "@/components/ui/empty-state";
import { CREATE_STRATEGY } from "@/constants/empty-state";

// `hasNewButton` says the page already has "New strategy" in its header: one way to add a strategy is enough
export function PortfoliosEmpty({
  hasNewButton = false,
}: {
  hasNewButton?: boolean;
}) {
  return (
    <EmptyState
      icon="portfolio"
      title="Start your first strategy"
      description="Tell it your idea. It researches, builds and tests the rules, then trades with your approval."
      primary={hasNewButton ? undefined : CREATE_STRATEGY}
    >
      <StarterIdeas />
    </EmptyState>
  );
}
