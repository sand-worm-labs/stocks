"use client";

import { useState } from "react";

import { AmountField } from "@/components/Money/AmountField";
import { GetTestUsdcButton } from "@/components/scaffold-eth/GetTestUsdcButton";
import { UsdcBalance } from "@/components/scaffold-eth/UsdcBalance";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { WalletTradeFooter } from "@/components/Trading/WalletTradeFooter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { TRIGGER_CLASSNAME } from "@/constants/components/portfolio-detail/shared";
import {
  MIN_BUY_AMOUNT,
  QUICK_FRACTIONS,
  TESTNET_DEPOSIT_MAX,
} from "@/constants/trade";
import { useWalletUsdc } from "@/hooks/scaffold-eth/useWalletUsdc";
import { formatAmount, formatPercent } from "@/lib/format";
import { TRADE_SIDE } from "@/lib/money/trade.constants";
import { readAmount } from "@/lib/portfolios/amount";
import { cn } from "@/lib/utils";

type WalletBuyDialogProps = {
  strategyId: string;
  symbol: string;
  className?: string;
};

const START = 25;

// Buys more of one stock with the wallet's USDC
export function WalletBuyDialog({
  strategyId,
  symbol,
  className,
}: WalletBuyDialogProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(START.toFixed(2));
  const { reading: wallet } = useWalletUsdc();
  const balance = typeof wallet === "object" ? wallet.balance : undefined;
  const max = Math.min(balance ?? TESTNET_DEPOSIT_MAX, TESTNET_DEPOSIT_MAX);
  const reading = readAmount(text, {
    min: MIN_BUY_AMOUNT,
    max,
    under: least => `The least you can buy is ${least.toFixed(2)} USDC`,
    over: most => `Your wallet holds ${formatAmount(most)} USDC`,
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={cn(TRIGGER_CLASSNAME, className)}>
        Buy
      </DialogTrigger>
      <DialogContent
        aria-label={`Buy ${symbol}`}
        className="max-w-[480px] gap-4"
      >
        <div className="flex items-center gap-2.5 pr-8">
          <StockAvatar symbol={symbol} className="size-8" />
          <div className="flex flex-col">
            <DialogTitle>Buy {symbol}</DialogTitle>
            <DialogDescription>
              Paid from your wallet: <UsdcBalance />
            </DialogDescription>
          </div>
        </div>
        <AmountField
          id={`buy-${symbol}`}
          label="Amount to buy"
          text={text}
          onText={setText}
          reading={reading}
          min={MIN_BUY_AMOUNT}
          max={max}
          quick={QUICK_FRACTIONS.map(fraction => ({
            label: formatPercent(fraction),
            amount: max * fraction,
          }))}
          note={<GetTestUsdcButton />}
        />
        <WalletTradeFooter
          strategyId={strategyId}
          request={
            reading.amount === undefined
              ? undefined
              : {
                  action: TRADE_SIDE.buy,
                  amount: reading.amount,
                  symbols: [symbol],
                }
          }
          label="Buy"
          done={({ total }) =>
            `Bought ${symbol} for ${formatAmount(total)} USDC`
          }
          onClose={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
