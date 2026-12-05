import type { Address, PublicClient } from "viem";
import { isSameAddress } from "../../common/address.js";
import { stockPoolAbi } from "../../infrastructure/base-sepolia/testnet.abis.js";
import { readEach } from "../../infrastructure/multicall.js";
import type { KeeperState, Plan, Reading } from "./keeper-types.js";
import type { Market } from "./market-files.js";
import { tickOf } from "./pool-math.js";

type Held = { reserve0: bigint; reserve1: bigint };

export async function readReserves(
  reader: PublicClient,
  pools: Address[]
): Promise<(Held | undefined)[]> {
  const answers = await readEach(
    reader,
    pools.map(address => ({
      address,
      abi: stockPoolAbi,
      functionName: "reserves",
    }))
  );
  return answers.map(answer => {
    if (!Array.isArray(answer)) return undefined;
    const [reserve0, reserve1] = answer;
    return typeof reserve0 === "bigint" &&
      typeof reserve1 === "bigint" &&
      reserve0 > 0n &&
      reserve1 > 0n
      ? { reserve0, reserve1 }
      : undefined;
  });
}

export const getReservePrice = ({ reserve0, reserve1 }: Held) =>
  Number(reserve1) / Number(reserve0);

export function isFirstToken(state: KeeperState, market: Market): boolean {
  const first = state.token0.get(market.pool);
  return first !== undefined && isSameAddress(first, market.stock);
}

export async function rememberFirstTokens(
  reader: PublicClient,
  markets: Market[],
  state: KeeperState
): Promise<void> {
  const unknown = markets.filter(({ pool }) => !state.token0.has(pool));
  const answers = await readEach(
    reader,
    unknown.map(({ pool }) => ({
      address: pool,
      abi: stockPoolAbi,
      functionName: "token0",
    }))
  );
  unknown.forEach(({ pool }, index) => {
    const first = answers[index];
    if (typeof first === "string") state.token0.set(pool, first as Address);
  });
}

export async function findPlansStillApart(
  { reader, config }: Reading,
  plans: Plan[]
): Promise<Plan[]> {
  const held = await readReserves(
    reader,
    plans.map(({ market }) => market.pool)
  );
  return plans.filter((plan, index) => {
    const now = held[index];
    return (
      now !== undefined &&
      Math.abs(tickOf(getReservePrice(now)) - tickOf(plan.toPrice)) >
        config.settleTicks
    );
  });
}
