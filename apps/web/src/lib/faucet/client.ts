import { createPublicClient, http, type PublicClient } from "viem"

import { FAUCET_CHAIN } from "@/constants/faucet"

// The client is made once, and shared with whatever waits for a claim to land. The public RPC turns away a burst of requests, so reads asked for
// together go as one multicall, and one that is turned away is tried again.
export const faucetClient = createPublicClient({
  chain: FAUCET_CHAIN,
  transport: http(undefined, { retryCount: 5 }),
  batch: { multicall: true },
}) as PublicClient
