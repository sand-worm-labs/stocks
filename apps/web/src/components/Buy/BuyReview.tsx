"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { AmountField } from "@/components/Money/AmountField";
import { StockWarnings } from "@/components/Playbook/StockWarnings";
import { GetTestUsdcButton } from "@/components/scaffold-eth/GetTestUsdcButton";
import { UsdcBalance } from "@/components/scaffold-eth/UsdcBalance";
import { ThinPoolAsk } from "@/components/Trading/ThinPoolAsk";
import { WaitForRulesAsk } from "@/components/Trading/WaitForRulesAsk";
import { WalletTradeButton } from "@/components/Trading/WalletTradeButton";
import { Checkbox } from "@/components/ui/checkbox";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { DialogClose, DialogTitle } from "@/components/ui/dialog";
import { routeHref } from "@/config/routes";
import {
  DEFAULT_SLIPPAGE,
  MIN_BUY_AMOUNT,
  QUICK_FRACTIONS,
  SLIPPAGE_CHOICES,
  TRADE_CHAIN,
} from "@/constants/trade";
import {
  tradeError,
  useWalletTrade,
} from "@/hooks/scaffold-eth/use-wallet-trade";
import { useWalletUsdc } from "@/hooks/scaffold-eth/useWalletUsdc";
import { useTradeQuote } from "@/hooks/use-trade-quote";
import { formatAmount, formatCount, formatPercent } from "@/lib/format";
import { withFee } from "@/lib/money/fee";
import { buildCostLines, reviewOrders } from "@/lib/money/review";
import { TRADE_SIDE } from "@/lib/money/trade.constants";
import { readAmount } from "@/lib/portfolios/amount";
import type { ResearchResult } from "@/lib/research/result";
import { cn } from "@/lib/utils";
import type { Order, Report } from "@/types/report";
import type { Session } from "@/types/session";

import { CostLines } from "./CostLines";
import { HonestyCheck } from "./HonestyCheck";
import { OrdersTable } from "./OrdersTable";

export type BuyReviewProps = {
  orders: Order[];
  // Missing for a purchase that was never researched
  report?: Report;
  portfolioId: string;
  network: Session["network"];
  // One of the made-up strategies: there is nothing to pay for, so buying only shows how it would go
  demo?: boolean;
  // What real research found, when it has: the honesty check then says that, instead of the template's
  research?: Pick<ResearchResult, "verdict" | "checks">;
};

// `onConnect` runs as the wallet's own window opens, which can't be used from behind a dialog
type BuyReviewViewProps = BuyReviewProps & {
  onBought: () => void;
  onConnect: () => void;
};

export function BuyReview({
  orders: planned,
  report,
  portfolioId,
  network,
  demo,
  research,
  onBought,
  onConnect,
}: BuyReviewViewProps) {
  const router = useRouter();
  const { chain, reading: walletReading } = useWalletUsdc();
  const [slippage, setSlippage] = useState(DEFAULT_SLIPPAGE);
  const [understood, setUnderstood] = useState(true);

  const plan = planned.reduce((sum, order) => sum + order.spend, 0);
  const [text, setText] = useState(plan.toFixed(2));
  const reading = readAmount(text, {
    min: MIN_BUY_AMOUNT,
    max: plan,
    under: least => `The least you can buy is ${least.toFixed(2)} USDC`,
    over: most =>
      `This strategy's budget is ${most.toFixed(2)} USDC. Raise the budget in its rules to put in more`,
  });
  const scale = reading.amount === undefined ? 0 : reading.amount / plan;
  const spend = reading.amount ?? 0;
  const slippageBps = Math.round(slippage * 10_000);
  const request =
    demo || reading.amount === undefined
      ? undefined
      : { action: TRADE_SIDE.buy, amount: reading.amount, slippageBps };
  const quote = useTradeQuote(portfolioId, request);
  const { trade, step, isTrading } = useWalletTrade(portfolioId);
  const orders = reviewOrders({ quote: quote.plan, planned, scale, slippage });
  // The pools take their fee out of what is spent, so a purchase from the wallet costs what is typed
  const total = demo ? withFee(spend) : spend;
  const balance =
    typeof walletReading === "object" ? walletReading.balance : undefined;
  const short =
    !demo &&
    chain?.id === TRADE_CHAIN.id &&
    balance !== undefined &&
    balance < total;

  const portfolioHref = routeHref("portfolio", undefined, portfolioId);
  const handleBought = () => {
    onBought();
    toast.success(
      `Your strategy is live with ${formatCount(orders.length, "stock")}`,
      {
        description: `Bought from your wallet · ${network.chain}`,
        action: portfolioHref
          ? {
              label: "View strategy",
              onClick: () => router.push(portfolioHref),
            }
          : undefined,
      }
    );
    router.push(portfolioHref ?? "/strategies");
    router.refresh();
  };

  const handleBuyExample = () => {
    onBought();
    toast.success(
      `Bought ${formatCount(orders.length, "stock")} for ${formatAmount(total)} USDC`,
      {
        description: `Demo strategy · ${network.chain}`,
      }
    );
    router.push(routeHref("portfolios") ?? "/strategies");
  };

  const handleBuy = async () => {
    if (!quote.request) return;
    try {
      await trade(quote.request);
      handleBought();
    } catch (error) {
      toast.error("Couldn't start the strategy", {
        description: tradeError(error),
      });
    }
  };

  const label = short
    ? "Not enough USDC"
    : `Buy for ${formatAmount(total)} USDC`;
  const canBuy = understood && reading.amount !== undefined;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 pr-8">
        <DialogTitle>Review</DialogTitle>
        <span className="text-ink-200 font-tertiary flex items-center gap-1.5 text-xs">
          <span aria-hidden="true" className="bg-link size-2 rounded-full" />
          {network.mode === "testnet" ? "Testnet" : "Live"} · {network.chain}
        </span>
      </div>

      <AmountField
        id="buy-amount"
        label="Amount to invest"
        text={text}
        onText={setText}
        reading={reading}
        min={MIN_BUY_AMOUNT}
        max={plan}
        quick={QUICK_FRACTIONS.map(fraction => ({
          label: formatPercent(fraction),
          amount: plan * fraction,
        }))}
        slider
        note={`Split across ${formatCount(planned.length, "stock")}`}
      />

      {!demo && (
        <p className="text-ink-200 -mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]">
          <span className={cn(short && "text-error")}>
            Your wallet: <UsdcBalance />
          </span>
          <GetTestUsdcButton />
        </p>
      )}

      <OrdersTable orders={orders} />

      {!demo && quote.error && quote.waitingAmount !== undefined && (
        <WaitForRulesAsk
          strategyId={portfolioId}
          amount={quote.waitingAmount}
          reason={quote.error}
          onDone={onBought}
        />
      )}
      {!demo && quote.error && quote.acceptThinPool && (
        <ThinPoolAsk reason={quote.error} onAccept={quote.acceptThinPool} />
      )}
      {!demo &&
        quote.error &&
        !quote.acceptThinPool &&
        quote.waitingAmount === undefined && (
          <p role="alert" className="text-error text-[13px] leading-5">
            {quote.error}
          </p>
        )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-ink-200 text-[13px]">
          Max slippage{" "}
          <span className="text-ink-400">
            · cancels if the price moves more
          </span>
        </span>
        <ChoiceChips
          label="Max slippage"
          choices={SLIPPAGE_CHOICES.map(value => ({
            value,
            label: formatPercent(value),
          }))}
          value={slippage}
          onChange={setSlippage}
        />
      </div>

      <CostLines
        lines={buildCostLines({ isExample: !!demo, spend, total })}
        total={total}
      />

      <HonestyCheck report={report} research={research} chain={network.chain} />

      {!demo && <StockWarnings symbols={planned.map(order => order.symbol)} />}

      <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-5">
        <Checkbox
          checked={understood}
          onChange={() => setUnderstood(value => !value)}
          aria-label="I understand these tokens track the shares' price and carry no voting rights"
          className="mt-0.5"
        />
        I understand these tokens track the shares&apos; price and carry no
        voting rights.
      </label>

      <div className="flex flex-wrap justify-end gap-2">
        <DialogClose
          className={buttonVariants({ intent: "outline", size: "compact" })}
        >
          Back
        </DialogClose>
        {demo ? (
          <button
            type="button"
            disabled={!canBuy}
            onClick={handleBuyExample}
            className={cn(
              buttonVariants({ intent: "dark", size: "compact" }),
              "disabled:cursor-not-allowed disabled:opacity-50"
            )}
          >
            {label}
          </button>
        ) : (
          <WalletTradeButton
            label={isTrading ? "Buying…" : label}
            step={step}
            disabled={!canBuy || short || !quote.plan}
            onClick={handleBuy}
            onConnect={onConnect}
          />
        )}
      </div>
    </>
  );
}
