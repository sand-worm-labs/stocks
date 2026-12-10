import type { ReactNode } from "react";

import { PortfolioStatusBadge } from "@/components/Portfolios/PortfolioStatusBadge";
import { TradingModeBadge } from "@/components/Trading/TradingModeBadge";
import type { Portfolio } from "@/types/portfolios";
import type { Session } from "@/types/session";

type PortfolioHeadingProps = {
  portfolio: Portfolio;
  mode: Session["network"]["mode"];
  menu?: ReactNode;
};

// What a strategy that trades or has closed is called and how it stands, with Manage at the far end
export function PortfolioHeading({
  portfolio,
  mode,
  menu,
}: PortfolioHeadingProps) {
  const { name, status } = portfolio;

  return (
    <>
      <h1 className="min-w-0 font-medium">{name}</h1>
      <PortfolioStatusBadge status={status} />
      <TradingModeBadge mode={mode} />
      {menu && <span className="ml-auto flex-none">{menu}</span>}
    </>
  );
}
