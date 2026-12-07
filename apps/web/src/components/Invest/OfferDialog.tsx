"use client";

import { useCallback, useEffect, useState } from "react";
import { PiCircleNotch, PiX } from "react-icons/pi";
import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWalletCalls } from "@/hooks/scaffold-eth/use-wallet-calls";
import { tradeError } from "@/hooks/scaffold-eth/use-wallet-trade";
import { formatPercent } from "@/lib/format";
import { getOffer, planInvestment } from "@/lib/invest/client";
import { splitOf } from "@/lib/money/split";
import { getErrorMessage } from "@/lib/strategies/client";
import { headerIconButtonClassName } from "@/styles/interactive";
import type {
  InvestRequest,
  Offer,
  OfferDetail,
  OfferKind,
} from "@/types/invest";

import { ConnectToInvest } from "./ConnectToInvest";
import { PositionBox } from "./PositionBox";

const QUICK = [25, 100, 250];
const MOST_STOCKS_LISTED = 8;
const TWO_STEPS =
  "Two steps: put the money in, then collect your shares once it has been processed, usually within a minute.";
const FOOTNOTE: Record<OfferKind, string> = {
  basket: TWO_STEPS,
  etf: TWO_STEPS,
  fund: "Your money goes into the fund's vault, and is bought into its stocks shortly after.",
  vault:
    "Your money goes into your own vault, and is bought into its stocks shortly after. Its stop rules sell for you.",
};
// `Omit` over a union would keep only what every request has
type DistributiveOmit<T, K extends keyof T> = T extends unknown
  ? Omit<T, K>
  : never;
// The contracts' ceiling until they are audited
const CEILING = 1_000;

export function OfferDialog({
  offer,
  onClose,
}: {
  offer: Offer;
  onClose: () => void;
}) {
  const { run, step, isSending, address } = useWalletCalls();
  const [detail, setDetail] = useState<OfferDetail>();
  const [problem, setProblem] = useState<string>();
  const [amount, setAmount] = useState("");
  const isFund = offer.kind === "fund";
  const isVault = offer.kind === "vault";
  // A vault answers to the wallet that made it and no other
  const isWrongWallet =
    isVault &&
    !!address &&
    address.toLowerCase() !== offer.wallet?.toLowerCase();

  const read = useCallback(
    () =>
      getOffer(offer.address, address)
        .then(setDetail)
        .catch((error: unknown) => setProblem(getErrorMessage(error))),
    [offer.address, address]
  );
  useEffect(() => {
    void read();
  }, [read]);

  const send = async (
    request: DistributiveOmit<InvestRequest, "wallet">,
    done: string
  ) => {
    try {
      await run(wallet =>
        planInvestment(offer.address, { ...request, wallet })
      );
      toast.success(done);
      setAmount("");
      await read();
    } catch (error) {
      toast.error("It didn't go through", { description: tradeError(error) });
    }
  };

  const split = splitOf(Number(amount) || 0, offer.stocks);
  const listed = split.slice(0, MOST_STOCKS_LISTED);
  const unlisted = split.length - listed.length;
  const isValid = Number(amount) >= 1 && Number(amount) <= CEILING;

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-[440px] *:shrink-0">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <DialogTitle>{offer.name}</DialogTitle>
            <DialogDescription>
              {offer.symbol ?? "Private vault"} · {offer.stocks.length} stocks ·
              test money on Base Sepolia
            </DialogDescription>
            {detail?.worth !== undefined && (
              <p className="text-ink-400 text-sm tabular-nums">
                {detail.worth.toFixed(2)} USDC in it now
              </p>
            )}
          </div>
          <DialogClose aria-label="Close" className={headerIconButtonClassName}>
            <PiX size={18} aria-hidden="true" />
          </DialogClose>
        </div>

        {problem && <p className="text-ink-400 text-sm">{problem}</p>}
        {detail?.position && (
          <PositionBox
            position={detail.position}
            isBusy={isSending}
            onClaim={() => send({ action: "claim" }, "Shares collected")}
            onCancel={() => send({ action: "cancel" }, "Money taken back")}
            onLeave={() =>
              send({ action: "leave" }, "Taken out to your wallet")
            }
            onAllow={allowed =>
              send(
                { action: "approve", amount: allowed },
                "Allowed. It is bought into the stocks shortly"
              )
            }
          />
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Amount in test USDC</span>
          <input
            type="number"
            inputMode="decimal"
            min={1}
            max={CEILING}
            value={amount}
            onChange={event => setAmount(event.target.value)}
            placeholder="0"
            className="bg-inputBg border-border-secondary dark:border-border-tertiary h-12 rounded-xl border px-4 text-lg tabular-nums outline-none"
          />
        </label>
        <div className="flex gap-2">
          {QUICK.map(quick => (
            <button
              key={quick}
              type="button"
              onClick={() => setAmount(String(quick))}
              className="border-border-secondary dark:border-border-tertiary hover:bg-hover-bg flex-1 rounded-full border py-1.5 text-sm"
            >
              {quick}
            </button>
          ))}
        </div>

        <ul aria-label="Stocks" className="flex flex-col gap-2">
          {listed.map(({ symbol, share, usdc }) => (
            <li key={symbol} className="flex items-center gap-2.5 text-sm">
              <StockAvatar symbol={symbol} className="size-7" />
              <span className="flex-1">{symbol}</span>
              {share !== undefined && (
                <span className="text-ink-400 tabular-nums">
                  {formatPercent(share)}
                </span>
              )}
              {usdc !== undefined && usdc > 0 && (
                <span className="w-20 text-right tabular-nums">
                  {usdc.toFixed(2)}
                </span>
              )}
            </li>
          ))}
          {unlisted > 0 && (
            <li className="text-ink-400 text-sm">and {unlisted} more</li>
          )}
        </ul>

        {isWrongWallet && (
          <p className="text-sm font-medium">
            Connect {offer.wallet?.slice(0, 6)}…{offer.wallet?.slice(-4)}, the
            wallet that made this vault.
          </p>
        )}
        {address ? (
          <button
            type="button"
            disabled={!isValid || isSending || isWrongWallet}
            aria-busy={isSending}
            onClick={() =>
              send(
                { action: "invest", amount: Number(amount) },
                isFund
                  ? "Invested"
                  : isVault
                    ? "Money is in. It is bought into the stocks shortly"
                    : "Money is in. Collect your shares in a minute"
              )
            }
            className={buttonVariants({
              intent: "primary",
              size: "compact",
              className: "h-11 gap-2 disabled:opacity-50",
            })}
          >
            {isSending && (
              <PiCircleNotch aria-hidden="true" className="animate-spin" />
            )}
            {step ?? "Invest"}
          </button>
        ) : (
          <ConnectToInvest />
        )}

        <p className="text-ink-400 text-xs leading-5">
          {FOOTNOTE[offer.kind]} Taking out sends you the stocks themselves and
          any USDC, not only cash. Unaudited contracts, test money only.
        </p>
      </DialogContent>
    </Dialog>
  );
}
