import { z } from "zod";

import { TESTNET_DEPOSIT_MAX } from "./trade.constants";
import { LEDGER_KIND } from "@/features/money/trade.constants";
import {
  StrategyError,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";

export const fundsSchema = z.object({
  direction: z.enum(["add", "remove"]),
  amount: z.number().positive().max(TESTNET_DEPOSIT_MAX),
});

// No symbols means everything the strategy holds
export const sellSchema = z.object({
  symbols: z.array(z.string().max(20)).max(50).optional(),
  share: z.number().gt(0).max(1),
});

type Funds = z.infer<typeof fundsSchema>;
type Sale = z.infer<typeof sellSchema>;

export const ADD_NEEDS_WALLET =
  "Money goes in as real test USDC from the person's own wallet, with Add funds on the strategy's page in the app. A simulated strategy takes no more";

// Takes cash out of a simulated strategy. Both the app and an agent come through here, so they can't disagree on the rules. Putting money in is
// a purchase from the person's wallet, which only the wallet can sign.
export async function changeFunds(
  service: StrategyService,
  ownerId: string,
  id: string,
  { direction, amount }: Funds
) {
  if (direction === "add") throw new StrategyError(ADD_NEEDS_WALLET, 409);
  const { record, lines } = await service.removeFunds(ownerId, id, amount);
  return {
    cash: record.cash,
    bought: lines.filter(({ kind }) => kind === LEDGER_KIND.buy).length,
  };
}

export async function sellStocks(
  service: StrategyService,
  ownerId: string,
  id: string,
  sale: Sale
) {
  const { record, lines } = await service.sell(ownerId, id, sale);
  const received = lines.reduce((sum, { usdc }) => sum + usdc, 0);
  return { cash: record.cash, received };
}
