import {
  createPublicClient,
  createWalletClient,
  http,
  defineChain,
  type Chain,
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

const reactiveLasna = defineChain({
  id: 5318007,
  name: "Reactive Lasna",
  nativeCurrency: { name: "Reactive", symbol: "REACT", decimals: 18 },
  rpcUrls: { default: { http: ["https://lasna-rpc.rnk.dev/"] } },
});

export function connectTestnet(
  rpcUrl: string,
  privateKey: Hex | undefined,
  chain: Chain = baseSepolia
): Testnet {
  if (!privateKey) throw new Error("MARKET_MAKER_PRIVATE_KEY is not set");
  const account = privateKeyToAccount(privateKey);

  return {
    wallet: createWalletClient({
      account,
      chain,
      transport: http(rpcUrl),
    }),
    testnet: connectTestnetReader(rpcUrl),
  };
}

// Where the vaults' reactive contracts are: the same key, paying in REACT
export const connectReactive = (rpcUrl: string, privateKey: Hex | undefined) =>
  connectTestnet(rpcUrl, privateKey, reactiveLasna);
