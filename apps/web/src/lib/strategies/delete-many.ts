import {
  closeStrategy,
  deleteStrategy,
  getErrorMessage,
} from "@/lib/strategies/client";
import type { Portfolio } from "@/types/portfolios";

// Selling what a wallet's strategy holds is signed by the wallet, one strategy at a time, so it can't be part of a batch
export const needsSignature = ({ status, trading, holdings }: Portfolio) =>
  status === "live" && trading === "wallet" && holdings.length > 0;

// Moves each to the trash, closing a live one first. One at a time, and one that fails doesn't stop the rest.
export async function deleteMany(portfolios: Portfolio[]) {
  const deleted: Portfolio[] = [];
  const failed: { portfolio: Portfolio; why: string }[] = [];

  for (const portfolio of portfolios) {
    try {
      if (portfolio.status === "live") await closeStrategy(portfolio.id);
      await deleteStrategy(portfolio.id);
      deleted.push(portfolio);
    } catch (error) {
      failed.push({ portfolio, why: getErrorMessage(error) });
    }
  }

  return { deleted, failed };
}
