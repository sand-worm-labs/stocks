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
          `block ${block.number}  ${describe(input, markets)}  ${shortHash(hash)}`
        );
    },
    onError: error => log(`watching failed: ${errorMessage(error)}`),
  });

  await new Promise<never>(() => undefined);
}

const shortHash = (hash: Hex) => `${hash.slice(0, 10)}…${hash.slice(-4)}`;

const symbolOf = (markets: Market[], token: Address) =>
  markets.find(({ stock }) => isSameAddress(stock, token))?.symbol;

function describe(input: Hex, markets: Market[]): string {
  const call = decodeCall(input);
  if (!call) return "transaction";

  if (call.functionName === "exactInputSingle") {
    const [{ tokenIn, tokenOut, amountIn }] = call.args;
    const boughtSymbol = symbolOf(markets, tokenOut);
    if (boughtSymbol)
      return `BUY   ${boughtSymbol.padEnd(8)} for $${Number(formatUnits(amountIn, USDC_PLACES)).toFixed(2)}`;
    const soldSymbol = symbolOf(markets, tokenIn) ?? "a stock";
    return `SELL  ${soldSymbol.padEnd(8)} ${Number(formatUnits(amountIn, STOCK_PLACES)).toFixed(4)} shares`;
  }
  if (call.functionName === "createStock") return `new stock ${call.args[1]}`;
  if (call.functionName === "createPool") return "new pool";
  if (call.functionName === "ownerMint")
    return `mint ${symbolOf(markets, call.args[0]) ?? "stock"} into a pool`;
  if (call.functionName === "mint") return "mint USDC";
  if (call.functionName === "sync") return "oracle sync";
  if (call.functionName === "approve") return "approve the router";
  return call.functionName;
}

function decodeCall(input: Hex) {
  try {
    return decodeFunctionData({ abi: KNOWN_CALLS, data: input });
  } catch {
    return undefined;
  }
}
