import { SWAP_FEE_RATE } from "@/constants/trade";
import { formatAmount, formatPercent } from "@/lib/format";
import type { WalletTradePlan } from "@/lib/strategies/client";
import type { Order } from "@/types/report";

// One stock of a purchase, as the review shows it: what is spent, what comes back, and the least that is accepted
export type ReviewOrder = Order & { minimum: number };

type ReviewOrders = {
  // The pools' quote once there is one
  quote: WalletTradePlan | undefined;
  // What the research worked out, which a made-up strategy shows and a real one shows until the quote arrives
  planned: Order[];
  // How much of the plan is being bought, from 0 to 1
  scale: number;
  slippage: number;
};

export function reviewOrders({
  quote,
  planned,
  scale,
  slippage,
}: ReviewOrders): ReviewOrder[] {
  if (quote) {
    return quote.legs.map(({ symbol, usdc, units, minimum, impact }) => ({
      symbol,
      spend: usdc,
      receive: units,
      minimum,
      impact,
    }));
  }

  return planned.map(({ symbol, spend, receive, impact }) => ({
    symbol,
    spend: spend * scale,
    receive: receive * scale,
    minimum: receive * scale * (1 - slippage),
    impact,
  }));
}

// What the purchase costs besides the stocks: an example takes the swap fee on top, the pools take theirs out of the price
export function buildCostLines({
  isExample,
  spend,
  total,
}: {
  isExample: boolean;
  spend: number;
  total: number;
}) {
  const spendLine = { label: "Spend", value: `${formatAmount(spend)} USDC` };
  if (isExample) {
    return [
      spendLine,
      {
        label: `Swap fees (${formatPercent(SWAP_FEE_RATE)})`,
        value: `${formatAmount(total - spend)} USDC`,
      },
      { label: "Network fee", value: "none for an example" },
    ];
  }
  return [
    spendLine,
    { label: "Pool fee (0.05%)", value: "inside the price" },
    { label: "Network fee", value: "a little test ETH" },
  ];
}
