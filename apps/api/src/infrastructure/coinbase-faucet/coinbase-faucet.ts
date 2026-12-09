import { CdpClient } from "@coinbase/cdp-sdk";
import type { Address, Hex } from "viem";

export type CoinbaseKeys = { keyId: string; keySecret: string };

/// Coinbase's faucet for Base Sepolia ETH, the same one apps/gas-keeper uses. It pays 0.0001 ETH a request and limits how often an address
/// and a key may ask each day. Answers the transaction that carries the ETH, which lands a few seconds later.
export function createCoinbaseFaucet(keys: CoinbaseKeys) {
  const cdp = new CdpClient({
    apiKeyId: keys.keyId,
    apiKeySecret: keys.keySecret,
  });
  return async (address: Address): Promise<Hex> => {
    const { transactionHash } = await cdp.evm.requestFaucet({
      address,
      network: "base-sepolia",
      token: "eth",
    });
    return transactionHash;
  };
}
