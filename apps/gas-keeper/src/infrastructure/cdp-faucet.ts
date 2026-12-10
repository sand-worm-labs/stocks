import { CdpClient } from "@coinbase/cdp-sdk";

import type { Faucet } from "../features/gas/daily-claims.js";

const NETWORK = "base-sepolia";

export function createCdpFaucet(keys: {
  cdpKeyId: string;
  cdpKeySecret: string;
}): Faucet {
  const cdp = new CdpClient({
    apiKeyId: keys.cdpKeyId,
    apiKeySecret: keys.cdpKeySecret,
  });
  return {
    claim: async address => {
      try {
        await cdp.evm.requestFaucet({
          address,
          network: NETWORK,
          token: "eth",
        });
        return "sent";
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (/rate limit/i.test(message)) return "slow-down";
        throw error;
      }
    },
  };
}
