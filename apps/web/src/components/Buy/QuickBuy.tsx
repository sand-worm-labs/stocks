"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { BacktestDialog } from "@/components/Backtest/BacktestDialog";
import { buttonVariants } from "@/components/Button/Button";
import { AmountField } from "@/components/Money/AmountField";
import { BACKTEST_LABEL } from "@/constants/studio";
import { MIN_BUY_AMOUNT, TESTNET_DEPOSIT_MAX } from "@/constants/trade";
import { askAgent } from "@/lib/agent/ask";
import { formatAmount } from "@/lib/format";
import { readAmount } from "@/lib/portfolios/amount";
import { getErrorMessage, skipResearch } from "@/lib/strategies/client";
import type { Order } from "@/types/report";
import type { Session } from "@/types/session";

import { ReviewAndBuy } from "./ReviewAndBuy";

type QuickBuyProps = {
  id: string;
  symbols: string[];
  // What buying would place, once an amount has been said
  orders?: Order[];
  network: Session["network"];
};

const SECONDARY = buttonVariants({ intent: "outline", size: "compact" });
const getTicker = (symbol: string) => symbol.replace(/c$/, "");

// A plain purchase on one card: how much, then Buy. Research and a backtest are there for whoever asks for them.
export function QuickBuy({ id, symbols, orders, network }: QuickBuyProps) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [isChanging, setIsChanging] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isChoosingTest, setIsChoosingTest] = useState(false);
  // The review opens by itself after an amount is given here, so giving one is not a step of its own
  const [hasJustSet, setHasJustSet] = useState(false);

  const planned = orders?.reduce((sum, { spend }) => sum + spend, 0);
  const isAsking = planned === undefined || isChanging;
  const reading = readAmount(text, {
    min: MIN_BUY_AMOUNT,
    max: TESTNET_DEPOSIT_MAX,
  });
  const names = symbols.map(getTicker).join(", ");

  const run = async (step: () => Promise<unknown>, failure: string) => {
    setIsBusy(true);
    try {
      await step();
      router.refresh();
    } catch (error) {
      toast.error(failure, { description: getErrorMessage(error) });
    } finally {
      setIsBusy(false);
    }
  };

  const setAmount = () =>
    run(async () => {
      await skipResearch(id, reading.amount);
      setIsChanging(false);
      setHasJustSet(true);
    }, "Couldn't set the amount");

  return (
    <section
      aria-label="Buy"
      className="bg-block-surface border-border-secondary dark:border-border-tertiary flex flex-col gap-4 rounded-2xl border p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-medium">Buy {names}</h2>
        <p className="text-ink-400 text-sm">
          {symbols.length > 1 ? "Split equally. " : ""}Bought once and held:
          nothing is sold unless you sell it.
        </p>
      </div>

      {isAsking ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={event => {
            event.preventDefault();
            if (reading.amount !== undefined) void setAmount();
          }}
        >
          <AmountField
            id="quick-amount"
            label="How much?"
            text={text}
            onText={setText}
            reading={text ? reading : { fraction: 0 }}
            min={MIN_BUY_AMOUNT}
            max={TESTNET_DEPOSIT_MAX}
          />
          <button
            type="submit"
            disabled={isBusy || reading.amount === undefined}
            className={buttonVariants({
              intent: "dark",
              size: "compact",
              className: "self-start disabled:opacity-50",
            })}
          >
            Continue
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <ReviewAndBuy
            label={`Buy ${formatAmount(planned)} USDC`}
            orders={orders ?? []}
            portfolioId={id}
            network={network}
            defaultOpen={hasJustSet}
          />
          <button
            type="button"
            onClick={() => setIsChanging(true)}
            className={SECONDARY}
          >
            Change amount
          </button>
        </div>
      )}

      <div className="border-border-secondary dark:border-border-tertiary flex flex-wrap items-center gap-2 border-t pt-4">
        <span className="text-ink-400 mr-1 text-sm">If you want:</span>
        <button
          type="button"
          className={SECONDARY}
          onClick={() => askAgent(`Research ${names}`)}
        >
          Research
        </button>
        <button
          type="button"
          className={SECONDARY}
          disabled={isBusy || isAsking}
          onClick={() => setIsChoosingTest(true)}
        >
          {BACKTEST_LABEL}
        </button>
      </div>
      <BacktestDialog
        id={id}
        isOpen={isChoosingTest}
        onOpenChange={setIsChoosingTest}
        onStarted={() => router.refresh()}
      />
    </section>
  );
}
