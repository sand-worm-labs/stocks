import { CdpClient } from "@coinbase/cdp-sdk";
import type { Address, Hex } from "viem";

export type CoinbaseKeys = { keyId: string; keySecret: string };

// A request that never answers would otherwise hold up every top-up waiting behind it
const TIMEOUT_MS = 30_000;

function withTimeout<T>(request: Promise<T>) {
  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    const error = new Error("Coinbase's faucet didn't answer in time");
    timer = setTimeout(() => reject(error), TIMEOUT_MS);
  });
  return Promise.race([request, timedOut]).finally(() => clearTimeout(timer));
}

/// Coinbase's faucet for Base Sepolia ETH, the same one apps/gas-keeper uses. It pays 0.0001 ETH a request and limits how often an address
/// and a key may ask each day. Answers the transaction that carries the ETH, which lands a few seconds later.
export function createCoinbaseFaucet(keys: CoinbaseKeys) {
  const cdp = new CdpClient({
    apiKeyId: keys.keyId,
    apiKeySecret: keys.keySecret,
  });
  return async (address: Address): Promise<Hex> => {
    const request = cdp.evm.requestFaucet({
      address,
      network: "base-sepolia",
      token: "eth",
    });
    const { transactionHash } = await withTimeout(request);
    return transactionHash;
  };
}
