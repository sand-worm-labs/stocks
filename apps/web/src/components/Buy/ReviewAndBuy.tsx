"use client";

import { useEffect, useState } from "react";

import { buttonVariants } from "@/components/Button/Button";
import { RecordPendingTrade } from "@/components/Trading/RecordPendingTrade";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { OPEN_BUY_EVENT } from "@/constants/trade";

import { BuyReview, type BuyReviewProps } from "./BuyReview";

type ReviewAndBuyProps = BuyReviewProps & {
  label?: string;
  intent?: "dark" | "outline";
  defaultOpen?: boolean;
};

export function ReviewAndBuy({
  label = "Review and trade",
  intent = "dark",
  defaultOpen = false,
  ...review
}: ReviewAndBuyProps) {
  const [open, setOpen] = useState(defaultOpen);

  // Buying without a backtest opens this same window, so there is one way to buy whichever way the person came
  useEffect(() => {
    const openIt = () => setOpen(true);
    window.addEventListener(OPEN_BUY_EVENT, openIt);
    return () => window.removeEventListener(OPEN_BUY_EVENT, openIt);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!review.demo && <RecordPendingTrade strategyId={review.portfolioId} />}
      <DialogTrigger className={buttonVariants({ intent, size: "compact" })}>
        {label}
      </DialogTrigger>
      <DialogContent aria-label="Review and trade">
        <DialogDescription className="sr-only">
          What buying would do: the amounts, the fees and the checks, to read
          before you buy.
        </DialogDescription>
        <BuyReview
          {...review}
          onBought={() => setOpen(false)}
          onConnect={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
