import type { ReactNode } from "react";

import { PortfolioIcon } from "@/components/Portfolios/PortfolioIcon";
import { PortfolioStatusBadge } from "@/components/Portfolios/PortfolioStatusBadge";
import { TradingModeBadge } from "@/components/Trading/TradingModeBadge";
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

export function PortfolioHeader({
  portfolio,
  actions,
  mode,
  chain,
}: PortfolioHeaderProps) {
  const { name, brief, status, startedAt, holdings } = portfolio;

  // As a market's header: on a phone the icon and name share a row, what it is has the full width under them and the actions
  // share one row at the bottom. From a tablet up the icon is beside all of it and the actions are at the right.
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div className="grid min-w-0 grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3 md:gap-x-4 md:gap-y-1.5">
        <PortfolioIcon
          name={name}
          brief={brief}
          className="size-12 rounded-2xl md:row-span-2 md:size-14"
          size={24}
        />
        <h1 className="min-w-0 text-2xl leading-8 font-medium break-words md:text-[32px] md:leading-10">
          {name}
        </h1>
        <p className="text-ink-400 col-span-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm md:col-span-1">
          <PortfolioStatusBadge status={status} />
          <TradingModeBadge mode={mode} long />
          <span>
            {startedAt && `Bought ${formatDay(startedAt)} · `}
            {formatCount(holdings.length, "stock")} + cash · {chain}
          </span>
        </p>
      </div>
      {actions && (
        <div className="flex w-full flex-none gap-2 md:w-auto">{actions}</div>
      )}
    </header>
  );
}
