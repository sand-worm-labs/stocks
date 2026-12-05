import { createPublicClient, http, type PublicClient } from "viem";
import { baseSepolia } from "viem/chains";

// Made once, to read Base Sepolia and to wait for what the wallet sends to land. The public RPC turns away a burst of requests, so reads asked
// for together go as one multicall, and one that is turned away is tried again.
export const testnetClient = createPublicClient({
  chain: baseSepolia,
  transport: http(undefined, { retryCount: 5 }),
  batch: { multicall: true },
}) as PublicClient;
