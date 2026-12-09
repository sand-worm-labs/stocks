import { createPublicClient, http } from "viem";
import { baseSepolia } from "viem/chains";

import type { Chain } from "../features/gas/top-up.js";

export function createChain(rpcUrl: string): Chain {
  const reader = createPublicClient({
    chain: baseSepolia,
    transport: http(rpcUrl, { retryCount: 3 }),
  });
  return { balanceOf: address => reader.getBalance({ address }) };
}
