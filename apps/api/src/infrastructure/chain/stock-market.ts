import {
  type Address,
  createPublicClient,
  erc20Abi,
  type Hex,
  http,
  parseEventLogs,
  zeroAddress,
} from "viem";

import { TRADE_SIDE, type TradeSide } from "@/features/money/trade.constants";
import {
  TEST_MARKET,
  TRADE_CHAIN,
} from "@/features/strategies/trading/trade.constants";
import {
  basketAbi,
  poolFactoryAbi,
  stockFaucetAbi,
  stockPoolAbi,
} from "./stock-market.abi";

export type Pool = {
  usdcReserve: bigint;
  stockReserve: bigint;
  feeBps: number;
};

// One swap the basket made, as its event tells it
export type ChainSwap = {
  side: TradeSide;
  trader: Address;
  ref: Hex;
  token: Address;
  usdc: bigint;
  units: bigint;
};

export type ChainTrade = { swaps: ChainSwap[]; at: Date };

// What trading needs to read from the chain. Nothing here signs or sends: the person's own wallet does that.
export type StockChain = {
  // Every stock the market has, by its symbol
  tokens(): Promise<Map<string, Address>>;
  pool(token: Address): Promise<Pool | undefined>;
  balance(token: Address, owner: Address): Promise<bigint>;
  allowance(token: Address, owner: Address, spender: Address): Promise<bigint>;
  // The basket's swaps in a transaction, once it is mined. Undefined when the transaction failed.
  trade(hash: Hex): Promise<ChainTrade | undefined>;
};

const MINED_WITHIN_MS = 60_000;

export function createStockChain(rpcUrl?: string): StockChain {
  // The public RPC turns away bursts, so reads asked for together go as one multicall, and a refused one is tried again
  const client = createPublicClient({
    chain: TRADE_CHAIN,
    transport: http(rpcUrl, { retryCount: 5 }),
    batch: { multicall: true },
  });
  let listed: Promise<Map<string, Address>> | undefined;

  async function readTokens() {
    const faucet = {
      address: TEST_MARKET.stocks,
      abi: stockFaucetAbi,
    } as const;
    const count = await client.readContract({
      ...faucet,
      functionName: "tokenCount",
    });
    const addresses = await client.multicall({
      allowFailure: false,
      contracts: Array.from({ length: Number(count) }, (_, index) => ({
        ...faucet,
        functionName: "tokens" as const,
        args: [BigInt(index)] as const,
      })),
    });
    const symbols = await client.multicall({
      allowFailure: false,
      contracts: addresses.map(address => ({
        address,
        abi: erc20Abi,
        functionName: "symbol" as const,
      })),
    });
    const tokens = new Map<string, Address>();
    // Anyone may add a token to the faucet under a name already taken, so the first of a name, the market's own, is the one that counts
    symbols.forEach(
      (symbol, i) => !tokens.has(symbol) && tokens.set(symbol, addresses[i]!)
    );
    return tokens;
  }

  return {
    tokens() {
      // Read once and kept; a read that failed is tried again next time
      listed ??= readTokens().catch((error: unknown) => {
        listed = undefined;
        throw error;
      });
      return listed;
    },

    async pool(token) {
      const address = await client.readContract({
        address: TEST_MARKET.poolFactory,
        abi: poolFactoryAbi,
        functionName: "getPool",
        args: [token, TEST_MARKET.usdc, TEST_MARKET.tickSpacing],
      });
      if (address === zeroAddress) return undefined;
      const pool = { address, abi: stockPoolAbi } as const;
      const [[reserve0, reserve1], token0, feeBps] = await Promise.all([
        client.readContract({ ...pool, functionName: "reserves" }),
        client.readContract({ ...pool, functionName: "token0" }),
        client.readContract({ ...pool, functionName: "feeBps" }),
      ]);
      const isStockFirst = token0.toLowerCase() === token.toLowerCase();
      return {
        stockReserve: isStockFirst ? reserve0 : reserve1,
        usdcReserve: isStockFirst ? reserve1 : reserve0,
        feeBps,
      };
    },

    balance: (token, owner) =>
      client.readContract({
        address: token,
        abi: erc20Abi,
        functionName: "balanceOf",
        args: [owner],
      }),

    allowance: (token, owner, spender) =>
      client.readContract({
        address: token,
        abi: erc20Abi,
        functionName: "allowance",
        args: [owner, spender],
      }),

    async trade(hash) {
      const receipt = await client.waitForTransactionReceipt({
        hash,
        timeout: MINED_WITHIN_MS,
      });
      if (receipt.status !== "success") return undefined;
      // Only the basket's own events count: any contract can emit an event that looks like one of these
      const own = receipt.logs.filter(
        ({ address }) =>
          address.toLowerCase() === TEST_MARKET.basket.toLowerCase()
      );
      const swaps = parseEventLogs({ abi: basketAbi, logs: own }).map(
        (log): ChainSwap => {
          const { trader, ref, stock } = log.args;
          if (log.eventName === "Bought")
            return {
              side: TRADE_SIDE.buy,
              trader,
              ref,
              token: stock,
              usdc: log.args.usdcIn,
              units: log.args.stockOut,
            };
          return {
            side: TRADE_SIDE.sell,
            trader,
            ref,
            token: stock,
            usdc: log.args.usdcOut,
            units: log.args.stockIn,
          };
        }
      );
      const block = await client.getBlock({ blockNumber: receipt.blockNumber });
      return { swaps, at: new Date(Number(block.timestamp) * 1000) };
    },
  };
}
