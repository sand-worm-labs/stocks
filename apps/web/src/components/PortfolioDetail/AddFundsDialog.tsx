"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { AmountField } from "@/components/Money/AmountField";
import { Money } from "@/components/Money/Money";
import { GetTestUsdcButton } from "@/components/scaffold-eth/GetTestUsdcButton";
import { UsdcBalance } from "@/components/scaffold-eth/UsdcBalance";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { WalletTradeFooter } from "@/components/Trading/WalletTradeFooter";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FancyIcon } from "@/components/ui/fancy-icon";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UsdcMark } from "@/components/UsdcMark/UsdcMark";
import {
  ADD_FUNDS_CHOICES,
  DEFAULT_ADD_FUNDS,
  MIN_BUY_AMOUNT,
  QUICK_FRACTIONS,
  TESTNET_DEPOSIT_MAX,
} from "@/constants/trade";
import { useWalletUsdc } from "@/hooks/scaffold-eth/useWalletUsdc";
import { formatAmount, formatCount, formatPercent } from "@/lib/format";
import { splitDeposit } from "@/lib/money/deposit";
import { TRADE_SIDE } from "@/lib/money/trade.constants";
import { readAmount } from "@/lib/portfolios/amount";
import { getErrorMessage, moveFunds } from "@/lib/strategies/client";
import { cn } from "@/lib/utils";
import type { Portfolio } from "@/types/portfolios";
import type { FundsDirection } from "@/types/ui";

const DIRECTIONS: { value: FundsDirection; label: string }[] = [
  { value: "add", label: "Add" },
  { value: "remove", label: "Remove" },
];

type AddFundsDialogProps = {
  portfolios: Portfolio[];
  cap: number;
  className?: string;
};

export function AddFundsDialog({
  portfolios,
  cap,
  className,
}: AddFundsDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<FundsDirection>("add");
  const [text, setText] = useState(DEFAULT_ADD_FUNDS.toFixed(2));
  const [chosen, setChosen] = useState(portfolios[0]?.id);
  const { reading: walletReading } = useWalletUsdc();
  // A simulated strategy takes no more money, so it isn't offered
  const choices = portfolios.filter(({ trading }) => trading !== "simulated");
  const portfolio = choices.find(({ id }) => id === chosen) ?? choices[0];
  if (!portfolio) return null;
  const adding = direction === "add";
  const isWallet = portfolio.trading === "wallet";
  const balance =
    typeof walletReading === "object" ? walletReading.balance : undefined;
  const worth = portfolio.holdings.reduce((sum, { value }) => sum + value, 0);
  // From a wallet, what goes in is what it holds, and what comes out is stocks sold. Otherwise only cash can be taken out.
  const walletMax = adding
    ? Math.min(balance ?? TESTNET_DEPOSIT_MAX, TESTNET_DEPOSIT_MAX)
    : worth;
  const max = isWallet
    ? walletMax
    : adding
      ? TESTNET_DEPOSIT_MAX
      : portfolio.cash;
  const reading = readAmount(text, {
    min: MIN_BUY_AMOUNT,
    max,
    under: least => `The least is ${least.toFixed(2)} USDC`,
    over: most =>
      isWallet
        ? adding
          ? `Your wallet holds ${formatAmount(most)} USDC`
          : `Its stocks are worth about ${formatAmount(most)} USDC`
        : adding
          ? `The most you can add at once is ${formatAmount(most)} USDC`
          : `Only ${most.toFixed(2)} USDC is in cash. Sell a stock to free up more`,
  });
  const amount = reading.amount ?? 0;
  const { buys, invested, cash, fees } = splitDeposit(
    portfolio,
    adding ? amount : 0,
    cap
  );
  // A strategy of the person's own really moves its money, and the page is read again to show it. A made-up one only says what would happen.
  const confirm = async () => {
    const summary = {
      title: `${adding ? "Added" : "Removed"} ${formatAmount(amount)} USDC`,
      description: !adding
        ? "Taken out of the strategy's cash."
        : invested > 0
          ? `Bought ${formatCount(buys.length, "stock")} with it.`
          : "Kept as cash.",
    };
    if (!portfolio.own)
      return void toast.success(summary.title, {
        description: summary.description,
      });
    try {
      await moveFunds(portfolio.id, adding ? "add" : "remove", amount);
      toast.success(summary.title, { description: summary.description });
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(`Couldn't ${adding ? "add" : "remove"} the funds`, {
        description: getErrorMessage(error),
      });
    }
  };

  const change = (next: FundsDirection) => {
    setDirection(next);
    setText(
      (next === "add"
        ? DEFAULT_ADD_FUNDS
        : Math.min(DEFAULT_ADD_FUNDS, portfolio.cash)
      ).toFixed(2)
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (next) {
          setDirection("add");
          setText(DEFAULT_ADD_FUNDS.toFixed(2));
        }
      }}
    >
      <DialogTrigger
        className={buttonVariants({
          intent: "dark",
          size: "compact",
          className,
        })}
      >
        Add funds
      </DialogTrigger>
      <DialogContent aria-label="Add funds" className="max-w-[480px]">
        <div className="flex items-center gap-3 pr-8">
          <FancyIcon name="funds" size={44} />
          <div className="flex flex-col">
            <DialogTitle>{adding ? "Add funds" : "Remove funds"}</DialogTitle>
            <DialogDescription>
              {isWallet
                ? adding
                  ? "Your test USDC buys more of the stocks, in the shares they are held in."
                  : "Stocks are sold, and the USDC goes back to your wallet."
                : adding
                  ? "New money is bought into stocks that have room under your rules."
                  : "Cash comes out of the strategy and back to your wallet."}
            </DialogDescription>
          </div>
        </div>

        {choices.length > 1 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-ink-400 text-xs font-medium">Add to</span>
            <Select value={portfolio.id} onValueChange={setChosen}>
              <SelectTrigger
                aria-label="Strategy to add to"
                className="w-full justify-between"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {choices.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div
          role="group"
          aria-label="Add or remove"
          className="bg-hover-bg grid grid-cols-2 gap-1 rounded-xl p-1 dark:bg-white/5"
        >
          {DIRECTIONS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={direction === value}
              onClick={() => change(value)}
              className={cn(
                "rounded-lg py-1.5 text-[13px] font-medium transition-colors",
                direction === value
                  ? "bg-ink-100 text-block-surface"
                  : "text-ink-400 hover:text-ink-100"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <AmountField
          id="funds-amount"
          label="Amount"
          text={text}
          onText={setText}
          reading={reading}
          min={MIN_BUY_AMOUNT}
          max={max}
          quick={
            adding
              ? ADD_FUNDS_CHOICES.map(({ value, label }) => ({
                  label,
                  amount: value,
                }))
              : QUICK_FRACTIONS.map(fraction => ({
                  label: formatPercent(fraction),
                  amount: portfolio.cash * fraction,
                }))
          }
          slider={!adding}
          note={
            isWallet ? (
              adding ? (
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Your wallet: <UsdcBalance />
                  </span>
                  <GetTestUsdcButton />
                </span>
              ) : undefined
            ) : adding ? undefined : (
              <>
                Cash: <Money value={portfolio.cash} />
              </>
            )
          }
        />

        {isWallet ? (
          <WalletTradeFooter
            strategyId={portfolio.id}
            request={
              reading.amount === undefined
                ? undefined
                : adding
                  ? { action: TRADE_SIDE.buy, amount: reading.amount }
                  : { action: TRADE_SIDE.sell, amount: reading.amount }
            }
            label={adding ? "Add" : "Withdraw"}
            done={({ total }) =>
              adding
                ? `Added ${formatAmount(total)} USDC`
                : `${formatAmount(total)} USDC is back in your wallet`
            }
            onClose={() => setOpen(false)}
          />
        ) : adding ? (
          <>
            <div className="flex flex-col gap-1">
              <h4 className="text-ink-400 text-xs font-medium">
                Where it goes
              </h4>
              <ul className="text-[13px]">
                {buys.map(({ symbol, spend }) => (
                  <li
                    key={symbol}
                    className="border-border-secondary dark:border-border-tertiary flex items-center justify-between gap-3 border-t py-2 first:border-t-0"
                  >
                    <span className="flex items-center gap-2 text-xs">
                      <StockAvatar symbol={symbol} className="size-5" />
                      {symbol}
                    </span>
                    <Money value={spend} signed className="text-[13px]" />
                  </li>
                ))}
                {cash > 0.005 && (
                  <li className="border-border-secondary dark:border-border-tertiary flex items-center justify-between gap-3 border-t py-2">
                    <span className="flex items-center gap-2 text-xs">
                      <UsdcMark className="size-5" />
                      Stays as cash
                    </span>
                    <Money value={cash} signed className="text-[13px]" />
                  </li>
                )}
              </ul>
            </div>

            <p className="bg-hover-bg border-hover-border rounded-[10px] border px-3 py-2.5 text-[13px] leading-5 dark:bg-white/5">
              {invested > 0
                ? `No stock goes past ${formatPercent(cap)}, and nothing is sold. `
                : `Every stock is at its ${formatPercent(cap)} cap, so all of it stays as cash. `}
              Fees about {formatAmount(fees)} USDC.
            </p>
          </>
        ) : (
          <p className="bg-hover-bg border-hover-border rounded-[10px] border px-3 py-2.5 text-[13px] leading-5 dark:bg-white/5">
            Only cash is taken out, so no stock is sold. Cash left:{" "}
            <Money value={Math.max(portfolio.cash - amount, 0)} />.
          </p>
        )}

        {!isWallet && (
          <div className="flex justify-end gap-2">
            <DialogClose
              className={buttonVariants({ intent: "outline", size: "compact" })}
            >
              Cancel
            </DialogClose>
            <button
              type="button"
              disabled={reading.amount === undefined}
              onClick={confirm}
              className={cn(
                buttonVariants({ intent: "dark", size: "compact" }),
                "disabled:pointer-events-none disabled:opacity-40"
              )}
            >
              {adding ? "Add" : "Remove"} {formatAmount(amount)} USDC
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
