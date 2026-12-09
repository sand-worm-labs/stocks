import { PiCircleNotch } from "react-icons/pi";

import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { formatAmount } from "@/lib/format";
import { TRADE_SIDE } from "@/lib/money/trade.constants";
import type { WalletTradePlan } from "@/lib/strategies/client";

import { ThinPoolAsk } from "./ThinPoolAsk";
import { WaitForRulesAsk } from "./WaitForRulesAsk";

type QuoteLinesProps = {
  plan?: WalletTradePlan;
  error?: string;
  isLoading: boolean;
  // Given when the error is a thin pool the person may buy from all the same
  acceptThinPool?: () => void;
  // Given when the buy can wait in the strategy's vault for rules that allow it only later
  strategyId?: string;
  waitingAmount?: number;
  onWaiting?: () => void;
};

// What the pools quote for a trade, a line a stock, with what comes to the wallet or leaves it
export function QuoteLines({
  plan,
  error,
  isLoading,
  acceptThinPool,
  strategyId,
  waitingAmount,
  onWaiting,
}: QuoteLinesProps) {
  if (error && strategyId && waitingAmount !== undefined)
    return (
      <WaitForRulesAsk
        strategyId={strategyId}
        amount={waitingAmount}
        reason={error}
        onDone={onWaiting}
      />
    );
  if (error && acceptThinPool)
    return <ThinPoolAsk reason={error} onAccept={acceptThinPool} />;
  if (error)
    return (
      <p role="alert" className="text-error text-[13px] leading-5">
        {error}
      </p>
    );
  if (isLoading)
    return (
      <p
        role="status"
        className="text-ink-400 flex items-center gap-2 text-[13px]"
      >
        <PiCircleNotch
          size={16}
          aria-hidden="true"
          className="motion-safe:animate-spin"
        />
        Getting the price from the pools…
      </p>
    );
  if (!plan) return null;

  const isMixed = new Set(plan.legs.map(({ side }) => side)).size > 1;
  const isBuy = plan.legs[0]?.side === TRADE_SIDE.buy;
  const sold = plan.legs
    .filter(({ side }) => side === TRADE_SIDE.sell)
    .reduce((sum, { usdc }) => sum + usdc, 0);
  const bought = plan.legs
    .filter(({ side }) => side === TRADE_SIDE.buy)
    .reduce((sum, { usdc }) => sum + usdc, 0);

  return (
    <dl className="text-[13px]">
      {plan.legs.map(({ symbol, side, usdc, units, impact }) => (
        <div
          key={symbol}
          className="border-border-secondary dark:border-border-tertiary flex items-center justify-between gap-3 border-t py-2"
        >
          <dt className="flex items-center gap-2 text-xs">
            <StockAvatar symbol={symbol} className="size-5" />
            {symbol}
          </dt>
          <dd className="flex flex-col items-end tabular-nums">
            <span>
              {side === TRADE_SIDE.buy
                ? `${units.toFixed(4)} for ${formatAmount(usdc)} USDC`
                : `${units.toFixed(4)} for about ${formatAmount(usdc)} USDC`}
            </span>
            <span className="text-ink-400 text-xs">
              price impact {(impact * 100).toFixed(2)}%
            </span>
          </dd>
        </div>
      ))}
      {isMixed ? (
        <>
          <div className="border-border-secondary dark:border-border-tertiary flex justify-between gap-3 border-t pt-2">
            <dt>Sold, comes to your wallet</dt>
            <dd className="tabular-nums">{formatAmount(sold)} USDC</dd>
          </div>
          <div className="flex justify-between gap-3 pt-1 font-medium">
            <dt>Spent on what is under, leaves your wallet</dt>
            <dd className="tabular-nums">{formatAmount(bought)} USDC</dd>
          </div>
        </>
      ) : (
        <div className="border-border-secondary dark:border-border-tertiary flex justify-between gap-3 border-t pt-2 font-medium">
          <dt>{isBuy ? "Leaves your wallet" : "Comes to your wallet"}</dt>
          <dd className="tabular-nums">{formatAmount(plan.total)} USDC</dd>
        </div>
      )}
      {plan.note && (
        <p className="text-ink-400 pt-2 text-xs leading-5">{plan.note}</p>
      )}
    </dl>
  );
}
