import type { PortfolioTab } from "@/types/ui";

// Which of a strategy's pages is open, from its address
export function findPortfolioTab(pathname: string): PortfolioTab {
  if (pathname.endsWith("/rules")) return "rules";
  if (pathname.endsWith("/activity")) return "activity";
  if (pathname.endsWith("/report")) return "report";
  return "overview";
}
