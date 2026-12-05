import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/Button/Button";
import { InvestList } from "@/components/Invest/InvestList";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { isInvestFilter } from "@/constants/invest";
import { getPortfolios } from "@/lib/portfolios/source";

export const metadata: Metadata = { title: "Invest" };

type InvestPageProps = { searchParams: Promise<{ show?: string }> };

export default async function InvestPage({ searchParams }: InvestPageProps) {
  const [{ show }, portfolios] = await Promise.all([
    searchParams,
    getPortfolios(),
  ]);
  // Only the person's own: the made-up ones can't be invested in
  const strategies = portfolios
    .filter(({ own, status }) => own && status !== "closed")
    .map(({ id, name, status, holdings }) => ({
      id,
      name,
      status,
      symbols: holdings.map(({ symbol }) => symbol),
    }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="funds"
        title="Invest"
        description="Baskets, ETFs and strategies. Test money only, not regulated funds."
        actions={
          <Link
            href="/baskets/new"
            className={buttonVariants({
              intent: "dark",
              size: "compact",
              className: "h-11",
            })}
          >
            Design basket
          </Link>
        }
      />
      <InvestList
        strategies={strategies}
        initialFilter={isInvestFilter(show) ? show : "all"}
      />
    </div>
  );
}
