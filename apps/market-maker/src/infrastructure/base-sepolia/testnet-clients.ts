import {
  createPublicClient,
  createWalletClient,
  http,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

export type Testnet = { wallet: WalletClient; testnet: PublicClient };

export function connectTestnetReader(rpcUrl: string): PublicClient {
  return createPublicClient({ transport: http(rpcUrl) });
}

export function connectTestnet(
  rpcUrl: string,
  privateKey: Hex | undefined
): Testnet {
  if (!privateKey) throw new Error("MARKET_MAKER_PRIVATE_KEY is not set");
  const account = privateKeyToAccount(privateKey);

  return {
    wallet: createWalletClient({
      account,
      chain: baseSepolia,
      transport: http(rpcUrl),
    }),
    testnet: connectTestnetReader(rpcUrl),
  };
}
