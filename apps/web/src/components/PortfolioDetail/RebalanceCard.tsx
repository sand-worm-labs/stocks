"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PiCircleNotch } from "react-icons/pi";
import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { Card } from "@/components/ui/card";
import { formatAmount, formatPercent } from "@/lib/format";
import { TRADE_SIDE } from "@/lib/money/trade.constants";
import {
  applyRebalance,
  getErrorMessage,
  previewRebalance,
  type RebalancePreview,
} from "@/lib/strategies/client";
import { cn } from "@/lib/utils";

// Putting a strategy that trades on testnet back inside its cap and its band. It is looked at first: what would be sold and bought, and the fees,
// are shown before anything is done, and only that is done when it is agreed to.
export function RebalanceCard({ id }: { id: string }) {
  const router = useRouter();
  const [preview, setPreview] = useState<RebalancePreview>();
  const [isWorking, setIsWorking] = useState(false);

  const look = async () => {
    setIsWorking(true);
    try {
      setPreview(await previewRebalance(id));
    } catch (error) {
      toast.error("Couldn't check the balance", {
        description: getErrorMessage(error),
      });
    } finally {
      setIsWorking(false);
    }
  };

  const apply = async () => {
    if (!preview?.approval) return;
    setIsWorking(true);
    try {
      await applyRebalance(id, preview.approval);
      toast.success("Rebalanced");
      setPreview(undefined);
      router.refresh();
    } catch (error) {
      // What changed since it was looked at is said, and it is looked at again rather than applied from what was seen
      toast.error("Couldn't rebalance", {
        description: getErrorMessage(error),
      });
      setPreview(undefined);
    } finally {
      setIsWorking(false);
    }
  };

  const plan = preview?.plan;

  return (
    <Card className="flex flex-col gap-3 p-5" aria-label="Balance">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">Balance</h2>
          <p className="text-ink-400 text-sm">
            Check that every stock is inside its cap and its band. Nothing is
            traded until you agree to it.
          </p>
        </div>
        {!plan && (
          <button
            type="button"
            onClick={look}
            disabled={isWorking}
            className={cn(
              buttonVariants({ intent: "outline", size: "compact" }),
              "gap-2"
            )}
          >
            {isWorking && (
              <PiCircleNotch aria-hidden="true" className="animate-spin" />
            )}
            Check balance
          </button>
        )}
      </div>

      {plan && !plan.isNeeded && (
        <p className="text-sm">
          Every stock is inside its cap and its band. There is nothing to trade.
        </p>
      )}

      {plan?.isNeeded && (
        <>
          <ul aria-label="Trades" className="flex flex-col gap-1.5 text-sm">
            {plan.trades.map(({ symbol, side, value }) => (
              <li
                key={`${side}-${symbol}`}
                className="flex justify-between gap-3"
              >
                <span>
                  {side === TRADE_SIDE.sell ? "Sell" : "Buy"} {symbol}
                </span>
                <span className="tabular-nums">{formatAmount(value)} USDC</span>
              </li>
            ))}
          </ul>
          <p className="text-ink-400 text-sm">
            Fees about {formatAmount(plan.fees)} USDC. Afterwards{" "}
            {formatAmount(plan.cashAfter)} USDC is cash
            {plan.cap
              ? `, and no stock is more than ${formatPercent(plan.cap)}`
              : ""}
            .
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={apply}
              disabled={isWorking}
              className={cn(
                buttonVariants({ intent: "dark", size: "compact" }),
                "gap-2"
              )}
            >
              {isWorking && (
                <PiCircleNotch aria-hidden="true" className="animate-spin" />
              )}
              Make these trades
            </button>
            <button
              type="button"
              onClick={() => setPreview(undefined)}
              disabled={isWorking}
              className={buttonVariants({ intent: "outline", size: "compact" })}
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </Card>
  );
}
