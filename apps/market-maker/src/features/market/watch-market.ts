import { decodeFunctionData, formatUnits, type Address, type Hex } from "viem";
import { isSameAddress } from "../../common/address.js";
import { errorMessage, log } from "../../common/log.js";
import type { MarketConfig } from "../../core/config/market.config.js";
import {
  faucetAbi,
  routerAbi,
  stockPoolAbi,
  stockPoolFactoryAbi,
  tokenAbi,
} from "../../infrastructure/base-sepolia/testnet.abis.js";
import { connectTestnetReader } from "../../infrastructure/base-sepolia/testnet-clients.js";
import { readMarkets, type Market } from "./market-files.js";
import { STOCK_PLACES, USDC_PLACES } from "./pool-math.js";

const KNOWN_CALLS = [
  ...routerAbi,
  ...faucetAbi,
  ...tokenAbi,
  ...stockPoolFactoryAbi,
  ...stockPoolAbi,
];
const MARKETS_REREAD_MS = 10_000;

export async function watchMarket(config: MarketConfig): Promise<void> {
  const reader = connectTestnetReader(config.testnetRpcUrl);
  let markets = await readMarkets(config.marketFile);
  let readAt = Date.now();
  log(
    `watching the transactions on ${config.testnetRpcUrl}; ${markets.length} pools in ${config.marketFile}`
  );

  reader.watchBlocks({
    includeTransactions: true,
    emitMissed: true,
    pollingInterval: 1000,
    onBlock: async block => {
      if (Date.now() - readAt > MARKETS_REREAD_MS) {
        markets = await readMarkets(config.marketFile);
        readAt = Date.now();
      }
      for (const { hash, input } of block.transactions)
        log(
          `block ${block.number}  ${describe(input, markets)}  ${shortenHash(hash)}`
        );
    },
    onError: error => log(`watching failed: ${errorMessage(error)}`),
  });

  await new Promise<never>(() => undefined);
}

type SwapArgs = { tokenIn: Address; tokenOut: Address; amountIn: bigint };

const shortenHash = (hash: Hex) => `${hash.slice(0, 10)}…${hash.slice(-4)}`;

const findSymbol = (markets: Market[], token: Address) =>
  markets.find(({ stock }) => isSameAddress(stock, token))?.symbol;

type Call = NonNullable<ReturnType<typeof decodeCall>>;

function describeSwap(
  { tokenIn, tokenOut, amountIn }: SwapArgs,
  markets: Market[]
): string {
  const boughtSymbol = findSymbol(markets, tokenOut);
  if (boughtSymbol) {
    const spent = Number(formatUnits(amountIn, USDC_PLACES)).toFixed(2);
    return `BUY   ${boughtSymbol.padEnd(8)} for $${spent}`;
  }
  const soldSymbol = findSymbol(markets, tokenIn) ?? "a stock";
  const shares = Number(formatUnits(amountIn, STOCK_PLACES)).toFixed(4);
  return `SELL  ${soldSymbol.padEnd(8)} ${shares} shares`;
}

const PLAIN_CALLS: Partial<Record<Call["functionName"], string>> = {
  createPool: "new pool",
  mint: "mint USDC",
  sync: "oracle sync",
  approve: "approve the router",
};

function describe(input: Hex, markets: Market[]): string {
  const call = decodeCall(input);
  if (!call) return "transaction";

  if (call.functionName === "exactInputSingle")
    return describeSwap(call.args[0], markets);
  if (call.functionName === "createStock") return `new stock ${call.args[1]}`;
  if (call.functionName === "ownerMint") {
    const symbol = findSymbol(markets, call.args[0]) ?? "stock";
    return `mint ${symbol} into a pool`;
  }
  return PLAIN_CALLS[call.functionName] ?? call.functionName;
}

function decodeCall(input: Hex) {
  try {
    return decodeFunctionData({ abi: KNOWN_CALLS, data: input });
  } catch {
    return undefined;
  }
}
