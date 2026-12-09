import type { ReactNode } from "react";
import { PiCaretLeft, PiCircleNotch, PiPlus } from "react-icons/pi";

import { AppLink } from "@/components/AppLink/AppLink";

import { buttonVariants } from "@/components/Button/Button";
import { StrategyManage } from "@/components/Strategy/StrategyManage";
import { Badge } from "@/components/ui/badge";
import { type Tone, TONE_DOT_CLASSNAME } from "@/constants/tone";
import { cn } from "@/lib/utils";
import type { WorkspacePhase } from "@/types/ui";

import { EditableName } from "./EditableName";

const MAIN_BUTTON = buttonVariants({
  intent: "dark",
  size: "compact",
  className: "h-9 gap-2 px-4 disabled:opacity-70",
});
// The same words as the window it opens
const TRADE_LABEL = "Review and trade";
// In the brand's colour, so it reads apart from the dark trade button beside it while trading stays the main one
const SECOND_BUTTON = buttonVariants({
  intent: "secondary",
  size: "compact",
  className: "h-9 gap-2 px-4 disabled:opacity-70",
});

type DraftHeaderProps = {
  id: string;
  name: string;
  // A strategy the person made, which can be renamed and managed
  isReal: boolean;
  phase: WorkspacePhase;
  status: { label: string; tone: Tone };
  confirm: {
    label: string;
    onConfirm: () => void;
    isBusy: boolean;
    isBlocked: boolean;
  };
  // Trading with nothing backtested yet, while the rules are set: marks it ready, then opens the same Review and trade window. Only a
  // strategy the person made can be traded.
  trade?: { onTrade: () => void; isBusy: boolean; isBlocked: boolean };
  // What takes the main button's place once it is ready to trade
  actions?: ReactNode;
};

function StatusBadge({
  status,
  className,
}: {
  status: DraftHeaderProps["status"];
  className: string;
}) {
  return (
    <Badge className={cn("w-fit gap-2 px-3 py-1", className)}>
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", TONE_DOT_CLASSNAME[status.tone])}
      />
      {status.label}
    </Badge>
  );
}

// The head of a strategy that is being made: where it has got to, what it is, Manage, and what to do next. Review and trade is always the
// main button, in the same place, as trading is what moves money; Run backtest sits beside it, outlined, while the rules are set.
export function DraftHeader({
  id,
  name,
  isReal,
  phase,
  status,
  confirm,
  trade,
  actions,
}: DraftHeaderProps) {
  // While the rules are set there are two buttons, which fill a phone's row alone, so the status (a short "Draft") stays by the name
  const isStatusWithActions = phase !== "rules";

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 lg:flex-nowrap">
      {/* Where it is and what it is called on one line: the idea behind it is read under Sources */}
      <div className="flex w-full min-w-0 items-center gap-x-3 sm:w-auto sm:flex-wrap sm:gap-y-1 lg:flex-nowrap [&_button]:min-w-0 [&_h1]:truncate [&_h1]:text-xl [&_h1]:leading-7 [&_input]:text-xl [&_input]:leading-7">
        <p className="text-ink-400 flex flex-none items-center gap-3 text-sm">
          <AppLink
            route="portfolios"
            className="hover:text-ink-100 transition-colors max-sm:-m-2 max-sm:p-2"
          >
            {/* On a phone an arrow back, so the name has the row */}
            <PiCaretLeft aria-hidden="true" size={18} className="sm:hidden" />
            <span className="max-sm:sr-only">Strategies</span>
          </AppLink>
          <span aria-hidden="true" className="max-sm:hidden">
            /
          </span>
        </p>
        {isReal ? (
          <EditableName id={id} name={name} />
        ) : (
          <h1 className="font-medium">{name}</h1>
        )}
        <StatusBadge
          status={status}
          className={isStatusWithActions ? "max-sm:hidden" : "flex-none"}
        />
      </div>

      {/* The page's actions kept together, the main one last */}
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-none">
        {/* On a phone the status leads the row of actions rather than taking a row of its own, when there is room */}
        {isStatusWithActions && (
          <StatusBadge status={status} className="mr-auto sm:hidden" />
        )}
        <AppLink
          route="newPortfolio"
          className="hover:bg-hover-bg flex h-9 items-center gap-2 rounded-full px-3 text-sm font-medium whitespace-nowrap max-xl:hidden"
        >
          <PiPlus aria-hidden="true" size={16} />
          New strategy
        </AppLink>
        {phase === "rules" && (
          <button
            type="button"
            onClick={confirm.onConfirm}
            disabled={confirm.isBusy || confirm.isBlocked}
            className={SECOND_BUTTON}
          >
            {confirm.isBusy && (
              <PiCircleNotch aria-hidden="true" className="animate-spin" />
            )}
            {confirm.label}
          </button>
        )}
        {phase === "rules" && trade && (
          <button
            type="button"
            onClick={trade.onTrade}
            disabled={trade.isBusy || trade.isBlocked}
            className={MAIN_BUTTON}
          >
            {TRADE_LABEL}
          </button>
        )}
        {/* Kept in its place while the backtest runs, so the way to trade never moves */}
        {phase === "researching" && isReal && (
          <button
            type="button"
            disabled
            title="Wait for the backtest to finish"
            className={MAIN_BUTTON}
          >
            {TRADE_LABEL}
          </button>
        )}
        {actions}
        {isReal && phase !== "researching" && (
          <StrategyManage id={id} name={name} status="draft" isIconOnly />
        )}
      </div>
    </header>
  );
}
