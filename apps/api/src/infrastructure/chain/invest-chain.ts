import { createPublicClient, http } from "viem";

import { TRADE_CHAIN } from "@/features/strategies/trading/trade.constants";

// Reads of the basket and fund contracts. Nothing here signs or sends: the person's own wallet does that.
export const createInvestClient = (rpcUrl?: string) =>
  createPublicClient({
    chain: TRADE_CHAIN,
    // The public RPC turns away bursts, so reads asked for together go as one multicall, and a refused one is tried again
    transport: http(rpcUrl, { retryCount: 5 }),
    batch: { multicall: true },
  });

export type InvestClient = ReturnType<typeof createInvestClient>;
