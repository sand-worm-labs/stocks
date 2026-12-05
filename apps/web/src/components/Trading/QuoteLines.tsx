import { PiCircleNotch } from "react-icons/pi";

import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { formatAmount } from "@/lib/format";
import { TRADE_SIDE } from "@/lib/money/trade.constants";
import type { WalletTradePlan } from "@/lib/strategies/client";

import { ThinPoolAsk } from "./ThinPoolAsk";

type QuoteLinesProps = {
  plan?: WalletTradePlan;
  error?: string;
  isLoading: boolean;
  // Given when the error is a thin pool the person may buy from all the same
  acceptThinPool?: () => void;
};

// What the pools quote for a trade, a line a stock, with what comes to the wallet or leaves it
export function QuoteLines({
  plan,
  error,
  isLoading,
  acceptThinPool,
}: QuoteLinesProps) {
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

  const isBuy = plan.legs[0]?.side === TRADE_SIDE.buy;

  return (
    <dl className="text-[13px]">
      {plan.legs.map(({ symbol, usdc, units, impact }) => (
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
              {isBuy
                ? `${units.toFixed(4)} for ${formatAmount(usdc)} USDC`
                : `${units.toFixed(4)} for about ${formatAmount(usdc)} USDC`}
            </span>
            <span className="text-ink-400 text-xs">
              price impact {(impact * 100).toFixed(2)}%
            </span>
          </dd>
        </div>
      ))}
      <div className="border-border-secondary dark:border-border-tertiary flex justify-between gap-3 border-t pt-2 font-medium">
        <dt>{isBuy ? "Leaves your wallet" : "Comes to your wallet"}</dt>
        <dd className="tabular-nums">{formatAmount(plan.total)} USDC</dd>
      </div>
    </dl>
  );
}
