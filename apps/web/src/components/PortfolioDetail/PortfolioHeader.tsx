import type { ReactNode } from "react";

import { PortfolioStatusBadge } from "@/components/Portfolios/PortfolioStatusBadge";
import { TradingModeBadge } from "@/components/Trading/TradingModeBadge";
import { StrategiesCrumb } from "@/components/Workspace/StrategiesCrumb";
import { formatDay } from "@/lib/dates";
import { formatCount } from "@/lib/format";
import type { Portfolio } from "@/types/portfolios";
import type { Session } from "@/types/session";

type PortfolioHeaderProps = {
  portfolio: Portfolio;
  actions?: ReactNode;
  mode: Session["network"]["mode"];
  chain: string;
};

// The head of a strategy that trades or has closed, laid out as a draft's is: where it is and what it is called, then what can be done
export function PortfolioHeader({
  portfolio,
  actions,
  mode,
  chain,
}: PortfolioHeaderProps) {
  const { name, status, startedAt, holdings } = portfolio;

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <StrategiesCrumb />
        <h1 className="min-w-0 truncate text-xl leading-7 font-medium">
          {name}
        </h1>
        <PortfolioStatusBadge status={status} />
        <TradingModeBadge mode={mode} long />
        <span className="text-ink-400 text-sm max-2xl:hidden">
          {startedAt && `Bought ${formatDay(startedAt)} · `}
          {formatCount(holdings.length, "stock")} + cash · {chain}
        </span>
      </div>
      {actions && (
        <div className="flex w-full flex-none gap-2 sm:w-auto">{actions}</div>
      )}
    </header>
  );
}
