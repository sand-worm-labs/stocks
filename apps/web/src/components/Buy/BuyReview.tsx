"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { buttonVariants } from "@/components/Button/Button"
import { GetTestUsdcButton } from "@/components/Faucet/GetTestUsdcButton"
import { AmountField } from "@/components/Money/AmountField"
import { VerdictPill } from "@/components/Report/VerdictPill"
import { StockAvatar } from "@/components/StockAvatar/StockAvatar"
import { WalletTradeButton } from "@/components/Trading/WalletTradeButton"
import { Checkbox } from "@/components/ui/checkbox"
import { ChoiceChips } from "@/components/ui/choice-chips"
import { DialogClose, DialogTitle } from "@/components/ui/dialog"
import { UsdcBalance } from "@/components/Wallet/UsdcBalance"
import { useWalletUsdc } from "@/components/Wallet/useWalletUsdc"
import { routeHref } from "@/config/routes"
import {
  DEFAULT_SLIPPAGE,
  MIN_BUY_AMOUNT,
  QUICK_FRACTIONS,
  SLIPPAGE_CHOICES,
  SWAP_FEE_RATE,
  TRADE_CHAIN,
} from "@/constants/trade"
import { useTradeQuote } from "@/hooks/use-trade-quote"
import { tradeError, useWalletTrade } from "@/hooks/use-wallet-trade"
import { formatAmount, formatPercent, pluralize } from "@/lib/format"
import { withFee } from "@/lib/money/fee"
import { readAmount } from "@/lib/portfolios/amount"
import type { ResearchResult } from "@/lib/research/result"
import { cn } from "@/lib/utils"
import type { Order, Report } from "@/types/report"
import type { Session } from "@/types/session"

const CELL = "border-border-secondary dark:border-border-tertiary border-t py-2.5 text-right tabular-nums"

export type BuyReviewProps = {
  orders: Order[]
  report: Report
  portfolioId: string
  network: Session["network"]
  // One of the made-up strategies: there is nothing to pay for, so buying only shows how it would go
  demo?: boolean
  // What real research found, when it has: the honesty check then says that, instead of the template's
  research?: Pick<ResearchResult, "verdict" | "checks">
}

// `onConnect` runs as the wallet's own window opens, which can't be used from behind a dialog
type BuyReviewViewProps = BuyReviewProps & { onBought: () => void; onConnect: () => void }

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
  const router = useRouter()
  const { chain, reading: walletReading } = useWalletUsdc()
  const [slippage, setSlippage] = useState(DEFAULT_SLIPPAGE)
  const [understood, setUnderstood] = useState(true)

  const plan = planned.reduce((sum, order) => sum + order.spend, 0)
  const [text, setText] = useState(plan.toFixed(2))
  const reading = readAmount(text, {
    min: MIN_BUY_AMOUNT,
    max: plan,
    under: (least) => `The least you can buy is ${least.toFixed(2)} USDC`,
    over: (most) => `The plan spends ${most.toFixed(2)} USDC. Edit the rules to spend more`,
  })
  const scale = reading.amount === undefined ? 0 : reading.amount / plan
  const spend = reading.amount ?? 0
  const slippageBps = Math.round(slippage * 10_000)
  const request =
    demo || reading.amount === undefined ? undefined : { action: "buy" as const, amount: reading.amount, slippageBps }
  const quote = useTradeQuote(portfolioId, request)
  const { trade, step, isTrading } = useWalletTrade(portfolioId)
  // The pools' quote once there is one; until then, and for a made-up strategy, what the research worked out
  const orders = quote.plan
    ? quote.plan.legs.map(({ symbol, usdc, units, minimum, impact }) => ({
        symbol,
        spend: usdc,
        receive: units,
        minimum,
        impact,
      }))
    : planned.map(({ symbol, spend, receive, impact }) => ({
        symbol,
        spend: spend * scale,
        receive: receive * scale,
        minimum: receive * scale * (1 - slippage),
        impact,
      }))
  // The pools take their fee out of what is spent, so a purchase from the wallet costs what is typed
  const total = demo ? withFee(spend) : spend
  const balance = typeof walletReading === "object" ? walletReading.balance : undefined
  const short = !demo && chain?.id === TRADE_CHAIN.id && balance !== undefined && balance < total
  const { panic, fits } = report.tolerance
  const costs = demo
    ? [
        { label: "Spend", value: `${formatAmount(spend)} USDC` },
        { label: `Swap fees (${formatPercent(SWAP_FEE_RATE)})`, value: `${formatAmount(total - spend)} USDC` },
        { label: "Network fee", value: "none for an example" },
      ]
    : [
        { label: "Spend", value: `${formatAmount(spend)} USDC` },
        { label: "Pool fee (0.05%)", value: "inside the price" },
        { label: "Network fee", value: "a little test ETH" },
      ]

  const portfolioHref = routeHref("portfolio", undefined, portfolioId)
  const done = () => {
    onBought()
    toast.success(`Your strategy is live with ${pluralize(orders.length, "stock")}`, {
      description: `Bought from your wallet · ${network.chain}`,
      action: portfolioHref ? { label: "View strategy", onClick: () => router.push(portfolioHref) } : undefined,
    })
    router.push(portfolioHref ?? "/strategies")
    router.refresh()
  }

  const buyExample = () => {
    onBought()
    toast.success(`Bought ${pluralize(orders.length, "stock")} for ${formatAmount(total)} USDC`, {
      description: `Demo strategy · ${network.chain}`,
    })
    router.push(routeHref("portfolios") ?? "/strategies")
  }

  const buy = async () => {
    if (!request) return
    try {
      await trade(request)
      done()
    } catch (error) {
      toast.error("Couldn't start the strategy", { description: tradeError(error) })
    }
  }

  const label = short ? "Not enough USDC" : `Buy for ${formatAmount(total)} USDC`
  const canBuy = understood && reading.amount !== undefined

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
        quick={QUICK_FRACTIONS.map((f) => ({ label: formatPercent(f), amount: plan * f }))}
        slider
        note={`Split across ${pluralize(planned.length, "stock")}`}
      />

      {!demo && (
        <p className="text-ink-200 -mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]">
          <span className={cn(short && "text-error")}>
            Your wallet: <UsdcBalance />
          </span>
          <GetTestUsdcButton />
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] border-collapse text-[13px]">
          <thead>
            <tr className="text-ink-400 text-xs font-medium">
              <th scope="col" className="pb-1.5 text-left font-medium">
                Buy
              </th>
              {["Spend", "You get", "At least", "Price impact"].map((heading) => (
                <th key={heading} scope="col" className="pb-1.5 text-right font-medium">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orders.map(({ symbol, spend, receive, minimum, impact }) => (
              <tr key={symbol}>
                <td className="border-border-secondary dark:border-border-tertiary border-t py-2.5">
                  <span className="flex items-center gap-2 text-xs">
                    <StockAvatar symbol={symbol} className="size-[22px]" />
                    {symbol}
                  </span>
                </td>
                <td className={CELL}>{formatAmount(spend)} USDC</td>
                <td className={CELL}>{receive.toFixed(4)}</td>
                <td className={cn(CELL, "text-ink-200")}>{minimum.toFixed(4)}</td>
                <td className={cn(CELL, "text-emerald-700 dark:text-emerald-400")}>{(impact * 100).toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!demo && quote.error && (
        <p role="alert" className="text-error text-[13px] leading-5">
          {quote.error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-ink-200 text-[13px]">
          Max slippage <span className="text-ink-400">· cancels if the price moves more</span>
        </span>
        <ChoiceChips
          label="Max slippage"
          choices={SLIPPAGE_CHOICES.map((value) => ({ value, label: formatPercent(value) }))}
          value={slippage}
          onChange={setSlippage}
        />
      </div>

      <dl className="flex flex-col gap-1.5 text-[13px]">
        {costs.map(({ label, value }) => (
          <div key={label} className="text-ink-200 flex justify-between gap-3">
            <dt>{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="border-border-secondary dark:border-border-tertiary flex justify-between gap-3 border-t pt-2 font-medium">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatAmount(total)} USDC</dd>
        </div>
      </dl>

      <div className="bg-hover-bg border-hover-border flex flex-col gap-2 rounded-xl border p-3.5 dark:bg-white/5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-medium">Honesty check</span>
          {research?.verdict ? (
            <span className="text-[13px]">{research.verdict.label}</span>
          ) : (
            <VerdictPill verdict={report.verdict} plain />
          )}
        </div>
        {research ? (
          <ul className="flex flex-col gap-1.5 text-[13px] leading-5">
            {research.checks
              .filter(({ tone }) => tone !== "good")
              .slice(0, 3)
              .map(({ text }) => (
                <li key={text}>{text}</li>
              ))}
          </ul>
        ) : report.preview ? (
          <p className="text-[13px] leading-5">
            The research agent isn&apos;t connected yet, so these results are an example and there is no honesty check
            to show. Buying spends real test USDC from your wallet on {network.chain}, which has no value off the test
            network.
          </p>
        ) : (
          <p className="text-[13px] leading-5">
            Beats holding the S&amp;P 500 in the backtest,{" "}
            {fits ? `fits your ${formatPercent(panic)}, but` : `is past your ${formatPercent(panic)}, and`} most of the
            return is market risk, not skill.
          </p>
        )}
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-5">
        <Checkbox
          checked={understood}
          onChange={() => setUnderstood((value) => !value)}
          aria-label="I understand these tokens track the shares' price and carry no voting rights"
          className="mt-0.5"
        />
        I understand these tokens track the shares&apos; price and carry no voting rights.
      </label>

      <div className="flex flex-wrap justify-end gap-2">
        <DialogClose className={buttonVariants({ intent: "outline", size: "compact" })}>Back</DialogClose>
        {demo ? (
          <button
            type="button"
            disabled={!canBuy}
            onClick={buyExample}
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
            onClick={buy}
            onConnect={onConnect}
          />
        )}
      </div>
    </>
  )
}
