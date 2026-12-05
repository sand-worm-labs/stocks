import type { Address, Hex } from "viem";

import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";

// One transaction for the person's wallet to send. Without `to` it makes a contract.
export type Call = { label: string; to?: Address; data: Hex };

export const refuse = (
  message: string,
  status: StrategyError["status"] = 422
): never => {
  throw new StrategyError(message, status);
};

export const sameAddress = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();
