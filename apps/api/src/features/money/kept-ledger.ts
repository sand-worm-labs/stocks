// The ledger's lines as the database holds them, with real dates. What they come to is worked out in one place, ledger.ts.
import { LEDGER_KIND, type LedgerKind } from "@/features/money/trade.constants";
import { Holding } from "@/features/strategies/types/kept-record";

const SWAP_FEE_RATE = 0.003;

// One line of what happened to a strategy's cash and stocks. A buy or sell names the stock and the units (negative for a sale). `usdc` is
// the effect on the strategy's cash, fee included: what is spent is negative.
export type LedgerLine = {
  kind: LedgerKind;
  symbol?: string;
  units?: number;
  price?: number;
  usdc: number;
  fee?: number;
  at: Date;
  txHash?: string;
  chainId?: number;
  wallet?: string;
};

export function buildOpeningLines(
  holdings: Holding[],
  amount: number,
  at: Date
): LedgerLine[] {
  const buys = holdings
    .filter(({ units }) => units > 0)
    .map(({ symbol, units, cost }): LedgerLine => {
      const fee = cost * SWAP_FEE_RATE;
      return {
        kind: LEDGER_KIND.buy,
        symbol,
        units,
        price: cost / units,
        usdc: -(cost + fee),
        fee,
        at,
      };
    });
  return [{ kind: LEDGER_KIND.deposit, usdc: amount, at }, ...buys];
}

export { positionsOf } from "./ledger";

export const sumDeposits = (lines: LedgerLine[]) =>
  lines.reduce(
    (sum, { kind, usdc }) => sum + (kind === LEDGER_KIND.deposit ? usdc : 0),
    0
  );
