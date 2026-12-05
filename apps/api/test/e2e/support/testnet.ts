// The hands of the testnet run: sending from the test wallets, moving a test pool's price, and running the real keeper once
import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { promisify } from "node:util";

import {
  type Address,
  createWalletClient,
  erc20Abi,
  type Hex,
  http,
  maxUint256,
  parseAbi,
} from "viem";
import { type PrivateKeyAccount, privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

import { keptVaults } from "@/features/invest/kept-vaults";
import type { Series } from "@/features/strategies/rules/price-series";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import { INVEST_MARKET } from "@/features/invest/invest.constants";
import { TEST_MARKET } from "@/features/strategies/trading/trade.constants";
import { createInvestClient } from "@/infrastructure/chain/invest-chain";
import { poolFactoryAbi } from "@/infrastructure/chain/stock-market.abi";
import { createStockChain } from "@/infrastructure/chain/stock-market";

const run = promisify(execFile);
const ROOT = join(__dirname, "../../../../..");
const MARKET_MAKER = join(ROOT, "apps/market-maker");
const RPC = process.env.E2E_RPC_URL ?? "https://sepolia.base.org";

export const OUT = process.env.E2E_OUT ?? join(ROOT, "apps/api/dist/e2e");
export const FAUCET = "0xFe0123123B3abf1bC7Bd3eeDF603b54489B993d1" as Address;

export const marketAbi = parseAbi([
  "function ownerMint(address token, address to, uint256 amount)",
  "function mint(address to, uint256 amount)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function sync()",
  "function createPool(address tokenA, address tokenB, int24 tickSpacing, uint16 feeBps) returns (address)",
  "function slot0() view returns (uint160, int24, uint16, uint16, uint16, bool)",
  "function exactInputSingle((address tokenIn, address tokenOut, int24 tickSpacing, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) returns (uint256)",
]);

export const client = createInvestClient(RPC);
export const chain = createStockChain();

const sleep = (ms: number) => new Promise(done => setTimeout(done, ms));

export const note = (line: string) => {
  mkdirSync(OUT, { recursive: true });
  appendFileSync(join(OUT, "run.log"), `${line}\n`);
};

export const keyFrom = (name: string) => {
  const written = process.env[name];
  if (!written) throw new Error(`${name} is not set`);
  const key = written.startsWith("0x") ? written : `0x${written}`;
  return privateKeyToAccount(key as Hex);
};

export const keeperKey = () => {
  const file = join(MARKET_MAKER, "deployments/base-sepolia/wallet.json");
  const { privateKey } = JSON.parse(readFileSync(file, "utf8")) as {
    privateKey: Hex;
  };
  return privateKeyToAccount(privateKey);
};

type Sending = { to?: Address; data?: Hex; value?: bigint };

// The public node is several behind one address, so a count of sent transactions can be a block old: a refused send is tried again
export async function send(
  from: PrivateKeyAccount,
  sending: Sending,
  label: string
) {
  const wallet = createWalletClient({
    account: from,
    chain: baseSepolia,
    // The public node can sit on a send for longer than viem waits by default
    transport: http(RPC, { retryCount: 5, timeout: 60_000 }),
  });
  for (let attempt = 0; ; attempt++) {
    try {
      const hash = await wallet.sendTransaction(sending);
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error(`reverted: ${hash}`);
      note(`tx ${label}: ${hash}`);
      // Long enough for the node that answers the next read to have the block
      await sleep(2_500);
      return { hash, receipt };
    } catch (error) {
      const isRetryable = /nonce|underpriced|already known|rate limit/i.test(
        String(error)
      );
      if (!isRetryable || attempt >= 4) throw error;
      await sleep(4_000);
    }
  }
}

// A contract just deployed isn't on every node behind the public address for a few seconds
export async function waitForCode(address: Address) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = await client.getCode({ address });
    if (code) break;
    await sleep(3_000);
  }
  await sleep(6_000);
}

export const balanceOf = (token: Address, holder: Address) =>
  client.readContract({
    address: token,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [holder],
  });

export const tokenOf = async (symbol: string) => {
  const tokens = await chain.tokens();
  const token = tokens.get(symbol);
  if (!token) throw new Error(`the test market has no ${symbol}`);
  return token;
};

export const poolOf = (token: Address) =>
  client.readContract({
    address: TEST_MARKET.poolFactory,
    abi: poolFactoryAbi,
    functionName: "getPool",
    args: [token, TEST_MARKET.usdc, TEST_MARKET.tickSpacing],
  });

// USDC for one whole token, at the pool now
export async function priceOf(token: Address) {
  const pool = await poolOf(token);
  const [usdc, stock] = await Promise.all([
    balanceOf(TEST_MARKET.usdc, pool),
    balanceOf(token, pool),
  ]);
  return Number(usdc) / 1e6 / (Number(stock) / 1e8);
}

export async function allow(
  from: PrivateKeyAccount,
  token: Address,
  spender: Address
) {
  const { encodeFunctionData } = await import("viem");
  const data = encodeFunctionData({
    abi: erc20Abi,
    functionName: "approve",
    args: [spender, maxUint256],
  });
  await send(from, { to: token, data }, "approve");
}

export async function call(
  from: PrivateKeyAccount,
  to: Address,
  functionName:
    | "ownerMint"
    | "mint"
    | "transfer"
    | "sync"
    | "createPool"
    | "exactInputSingle",
  args: readonly unknown[],
  label: string
) {
  const { encodeFunctionData } = await import("viem");
  // Each caller passes what its function takes; viem's types can't follow a name chosen at run time
  const data = encodeFunctionData({
    abi: marketAbi,
    functionName,
    args: args as never,
  });
  return send(from, { to, data }, label);
}

const allowed = new Set<string>();

// Moves a test pool's price by real swaps, in steps small enough that the vault's average-price check follows each one
export async function movePrice(
  keeper: PrivateKeyAccount,
  token: Address,
  factor: number
) {
  const pool = await poolOf(token);
  const steps = Math.ceil(Math.abs(Math.log(factor)) / Math.log(1.015));
  const each = factor ** (1 / steps);
  const isUp = factor > 1;
  const tokenIn = isUp ? TEST_MARKET.usdc : token;
  const tokenOut = isUp ? token : TEST_MARKET.usdc;
  if (!allowed.has(tokenIn)) {
    await allow(keeper, tokenIn, INVEST_MARKET.router);
    allowed.add(tokenIn);
  }
  for (let step = 0; step < steps; step++) {
    const reserve = await balanceOf(tokenIn, pool);
    const share = Math.sqrt(isUp ? each : 1 / each) - 1;
    const amountIn = BigInt(Math.round(Number(reserve) * share));
    if (isUp)
      await call(
        keeper,
        TEST_MARKET.usdc,
        "mint",
        [keeper.address, amountIn],
        "mint usdc"
      );
    else
      await call(
        keeper,
        FAUCET,
        "ownerMint",
        [token, keeper.address, amountIn],
        "mint stock"
      );
    const params = {
      tokenIn,
      tokenOut,
      tickSpacing: TEST_MARKET.tickSpacing,
      recipient: keeper.address,
      deadline: BigInt(Math.floor(Date.now() / 1000) + 100_000_000),
      amountIn,
      amountOutMinimum: 0n,
      sqrtPriceLimitX96: 0n,
    };
    await call(
      keeper,
      INVEST_MARKET.router,
      "exactInputSingle",
      [params],
      "move price"
    );
  }
}

export type Listed = { address: string; stocks: string[]; rules: RuleSpec[] };

// Stands in for the API's two routes the keeper asks, with the contracts of this run and the prices the test sets
export function keeperApi() {
  const vaults: (Listed & { block: number })[] = [];
  const funds: (Listed & { block: number })[] = [];
  const series: Series[] = [];
  let server: Server;
  let url = "";

  const setSeries = (symbol: string, closes: number[]) => {
    const found = series.find(one => one.symbol === symbol);
    if (found) found.series = closes;
    else series.push({ symbol, series: closes });
  };

  const start = async () => {
    server = createServer((request, response) => {
      const kept = request.url?.includes("/funds/") ? funds : vaults;
      void keptVaults(kept, { chain, stocks: async () => series }).then(
        answer => response.end(JSON.stringify(answer))
      );
    });
    await new Promise<void>(done => server.listen(0, done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };

  // One pass of the real keeper (apps/market-maker), which trades only what is listed here
  const keep = async () => {
    mkdirSync(OUT, { recursive: true });
    const { stdout } = await run("npx", ["tsx", "src/invest.ts", "once"], {
      cwd: MARKET_MAKER,
      env: {
        ...process.env,
        DRY_RUN: "false",
        STOCKS_API_URL: url,
        INVEST_FILE: join(OUT, "investing.json"),
        INVEST_RPC_URL: RPC,
      },
      timeout: 240_000,
    });
    note(stdout.trim());
    await sleep(3_000);
    return stdout;
  };

  return {
    vaults,
    funds,
    setSeries,
    start,
    keep,
    stop: () => server.close(),
  };
}
