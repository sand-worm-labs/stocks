"use client";

import { useState } from "react";

import { AmountField } from "@/components/Money/AmountField";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { WalletTradeFooter } from "@/components/Trading/WalletTradeFooter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ALL } from "@/constants/components/portfolio-detail/sell-dialog";
import { MIN_SELL_AMOUNT, QUICK_FRACTIONS } from "@/constants/trade";
import { formatAmount, formatPercent, formatCount } from "@/lib/format";
import { TRADE_SIDE } from "@/lib/money/trade.constants";
import { readAmount } from "@/lib/portfolios/amount";
import type { Portfolio } from "@/types/portfolios";

type WalletSellDialogProps = {
  portfolio: Portfolio;
  symbol?: string;
  pickable?: boolean;
  triggerClassName: string;
};

// Sells a share of one stock, or all of them, for test USDC that goes to the wallet
export function WalletSellDialog({
  portfolio,
  symbol: fixed,
  pickable,
  triggerClassName,
}: WalletSellDialogProps) {
  const [open, setOpen] = useState(false);
  const [symbol, setSymbol] = useState(
    pickable ? portfolio.holdings[0]?.symbol : fixed
  );
  const everything = symbol === undefined;
  const holding = portfolio.holdings.find(held => held.symbol === symbol);
  const held = holding?.value ?? 0;
  const [text, setText] = useState(held.toFixed(2));
  const reading = readAmount(text, {
    min: MIN_SELL_AMOUNT,
    max: held,
    under: least => `The least you can sell is ${least.toFixed(2)} USDC`,
    over: most => `You only hold ${most.toFixed(2)} USDC of it`,
  });
  if (!portfolio.holdings.length) return null;

  const request = () => {
    if (everything) return { action: TRADE_SIDE.sell };
    if (reading.amount === undefined) return undefined;
    return {
      action: TRADE_SIDE.sell,
      symbols: [symbol],
      share: reading.fraction,
    };
  };

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (next) setText(held.toFixed(2));
      }}
    >
      <DialogTrigger className={triggerClassName}>
        {everything && !pickable ? "Sell everything" : "Sell"}
      </DialogTrigger>
      <DialogContent
        aria-label={everything ? "Sell everything" : `Sell ${symbol}`}
        className="max-w-[480px] gap-4"
      >
        <div className="flex items-center gap-2.5 pr-8">
          <StockAvatar symbol={symbol ?? "$"} className="size-8" />
          <div className="flex flex-col">
            <DialogTitle>
              {everything ? "Sell everything" : `Sell ${symbol}`}
            </DialogTitle>
            <DialogDescription>
              {holding
                ? `You hold ${holding.units} · worth about ${formatAmount(held)} USDC`
                : formatCount(portfolio.holdings.length, "stock")}
              . The USDC goes to your wallet.
            </DialogDescription>
          </div>
        </div>

        {pickable && (
          <div className="flex flex-col gap-1.5">
            <span className="text-ink-400 text-xs font-medium">
              What to sell
            </span>
            <Select
              value={symbol ?? ALL}
              onValueChange={next => {
                const chosen = next === ALL ? undefined : next;
                setSymbol(chosen);
                setText(
                  (
                    portfolio.holdings.find(held => held.symbol === chosen)
                      ?.value ?? 0
                  ).toFixed(2)
                );
              }}
            >
              <SelectTrigger
                aria-label="What to sell"
                className="w-full justify-between"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {portfolio.holdings.map(({ symbol: name }) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
                <SelectItem value={ALL}>Everything</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        {!everything && holding && (
          <AmountField
            id={`sell-${symbol}`}
            label="Amount to sell"
            text={text}
            onText={setText}
            reading={reading}
            min={MIN_SELL_AMOUNT}
            max={held}
            quick={QUICK_FRACTIONS.map(fraction => ({
              label: formatPercent(fraction),
              amount: held * fraction,
            }))}
            slider
          />
        )}

        <WalletTradeFooter
          strategyId={portfolio.id}
          request={request()}
          label="Sell"
          intent={everything ? "danger" : "dark"}
          done={({ total }) => `Sold for ${formatAmount(total)} USDC`}
          onClose={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
