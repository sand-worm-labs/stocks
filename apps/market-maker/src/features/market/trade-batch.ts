import { formatEther, maxUint256, type Address } from "viem";
import { log } from "../../common/log.js";
import type { MarketConfig } from "../../core/config/market.config.js";
import {
  accountOf,
  type Call,
  sendInBatches,
} from "../../infrastructure/base-sepolia/send.js";
import {
  faucetAbi,
  routerAbi,
  tokenAbi,
} from "../../infrastructure/base-sepolia/testnet.abis.js";
import { asBigint, readEach } from "../../infrastructure/multicall.js";
import type { Aim, Goal, Plan, Trading } from "./keeper-types.js";
import { readReserves } from "./pool-readings.js";
import { swapToPrice, type Swap } from "./swap-to-price.js";

export async function tradeBatch(
  trading: Trading,
  aims: Aim[]
): Promise<number> {
  const { chain, reader, config } = trading;
  const held = await readReserves(
    reader,
    aims.map(({ plan }) => plan.market.pool)
  );
  const goals = aims.flatMap(({ plan, aim }, index): Goal[] => {
    const reserves = held[index];
    const swap =
      reserves && swapToPrice({ ...reserves, feeBps: config.feeBps }, aim);
    return swap ? [{ plan, swap }] : [];
  });
  if (goals.length === 0) return 0;

  const me = accountOf(chain);
  // Trading stops at the reserve and starts again as faucet ETH arrives, so the wallet never runs dry
  const balance = await reader.getBalance({ address: me });
  if (balance < config.gasReserve) {
    log(`${formatEther(balance)} ETH left, under the reserve: not trading`);
    return 0;
  }
  const needs = needsOf(config, goals);
  await mintWhatIsMissing(trading, needs, me);
  await approveRouterSpending(trading, needs, me);

  const calls = goals.map((goal): Call => tradeCall(config, goal, me));
  return sendInBatches(chain, config.batchSize, calls, "trades");
}

type Needs = Map<Address, { amount: bigint; isStock: boolean }>;

function needsOf(config: MarketConfig, goals: Goal[]): Needs {
  const needs: Needs = new Map();
  for (const { plan, swap } of goals) {
    const isStock = isStockIn(plan, swap);
    const token = isStock ? plan.market.stock : config.usdc;
    needs.set(token, {
      amount: (needs.get(token)?.amount ?? 0n) + swap.amountIn,
      isStock,
    });
  }
  return needs;
}

const isStockIn = ({ isStockToken0 }: Plan, { isToken0In }: Swap) =>
  isToken0In === isStockToken0;

function tradeCall(
  config: MarketConfig,
  { plan, swap }: Goal,
  me: Address
): Call {
  const [tokenIn, tokenOut] = isStockIn(plan, swap)
    ? [plan.market.stock, config.usdc]
    : [config.usdc, plan.market.stock];
  const params = {
    tokenIn,
    tokenOut,
    tickSpacing: config.tickSpacing,
    recipient: me,
    deadline: 0n,
    amountIn: swap.amountIn,
    amountOutMinimum: 0n,
    sqrtPriceLimitX96: swap.sqrtPriceLimitX96,
  };
  return {
    address: config.router,
    abi: routerAbi,
    functionName: "exactInputSingle",
    args: [params],
  };
}

async function mintWhatIsMissing(
  { chain, reader, config }: Trading,
  needs: Needs,
  me: Address
): Promise<void> {
  const tokens = [...needs.keys()];
  const held = await readEach(
    reader,
    tokens.map(address => ({
      address,
      abi: tokenAbi,
      functionName: "balanceOf",
      args: [me],
    }))
  );
  const mints = tokens.flatMap((token, index): Call[] => {
    const need = needs.get(token);
    const have = asBigint(held[index]);
    if (!need || have >= need.amount) return [];
    const missing = need.amount * 2n - have;
    return [
      need.isStock
        ? {
            address: config.faucet,
            abi: faucetAbi,
            functionName: "ownerMint",
            args: [token, me, missing],
          }
        : {
            address: token,
            abi: tokenAbi,
            functionName: "mint",
            args: [me, missing],
          },
    ];
  });
  await sendInBatches(chain, config.batchSize, mints, "mints");
}

async function approveRouterSpending(
  { chain, reader, config, state }: Trading,
  needs: Needs,
  me: Address
): Promise<void> {
  const unapproved = [...needs.keys()].filter(
    token => !state.approved.has(token)
  );
  const allowed = await readEach(
    reader,
    unapproved.map(address => ({
      address,
      abi: tokenAbi,
      functionName: "allowance",
      args: [me, config.router],
    }))
  );
  const approvals = unapproved.flatMap((token, index): Call[] => {
    const allowance = allowed[index];
    const needed = needs.get(token)?.amount ?? 0n;
    return typeof allowance === "bigint" && allowance >= needed
      ? []
      : [
          {
            address: token,
            abi: tokenAbi,
            functionName: "approve",
            args: [config.router, maxUint256],
          },
        ];
  });
  await sendInBatches(chain, config.batchSize, approvals, "approvals");
  for (const token of unapproved) state.approved.add(token);
}
