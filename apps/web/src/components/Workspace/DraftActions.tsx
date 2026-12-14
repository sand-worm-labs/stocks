import type { ReactNode } from "react";
import { PiCircleNotch } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import type { WorkspacePhase } from "@/types/ui";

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

type DraftActionsProps = {
  // A strategy the person made, which is the only kind that can be traded
  isReal: boolean;
  phase: WorkspacePhase;
  confirm: {
    label: string;
    onConfirm: () => void;
    isBusy: boolean;
    isBlocked: boolean;
  };
  // Trading with nothing backtested yet, while the rules are set: marks it ready, then opens the same Review and trade window
  trade?: { onTrade: () => void; isBusy: boolean; isBlocked: boolean };
  // What takes the main button's place once it is ready to trade
  actions?: ReactNode;
};

// What to do next with a strategy being made. Review and trade is always the main button, in the same place, as trading is what moves
// money; Run backtest sits beside it, outlined, while the rules are set and again once it is ready, as it can be run with other settings.
export function DraftActions({
  isReal,
  phase,
  confirm,
  trade,
  actions,
}: DraftActionsProps) {
  return (
    <>
      {(phase === "rules" || (phase === "ready" && isReal)) && (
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
    </>
  );
}
