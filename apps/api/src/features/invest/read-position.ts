import { type Address, erc20Abi } from "viem";

import { asUsdc, basketWorth, partOfWorth } from "@/features/money/shares";
import { marketSymbol } from "@/features/money/venue-prices";
import { TEST_MARKET } from "@/features/strategies/trading/trade.constants";
import {
  indexBasketAbi,
  strategyFundAbi,
  strategyVaultAbi,
} from "@/infrastructure/chain/invest.abi";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";
import type { StockChain } from "@/infrastructure/chain/stock-market";

import { MOST_EPOCHS } from "./invest.constants";

// A holding of shares as the chain has it, and what it is worth at the test pools
export type Held = {
  shares: bigint;
  supply: bigint;
  worth?: number;
};

export async function readFund(
  client: InvestClient,
  address: Address,
  wallet?: Address
) {
  const read = { address, abi: strategyFundAbi } as const;
  const [vault, supply, shares] = await Promise.all([
    client.readContract({ ...read, functionName: "vault" }),
    client.readContract({ ...read, functionName: "totalSupply" }),
    wallet
      ? client.readContract({
          ...read,
          functionName: "balanceOf",
          args: [wallet],
        })
      : 0n,
  ]);
  // The vault refuses to be valued while a pool's price can't be trusted
  const value = await client
    .readContract({
      address: vault,
      abi: strategyVaultAbi,
      functionName: "totalValue",
    })
    .catch(() => undefined);
  const worth = value === undefined ? undefined : asUsdc(value);
  return { shares, supply, worth, value };
}

export async function readBasket(
  client: InvestClient,
  chain: StockChain,
  address: Address,
  symbols: string[],
  wallet?: Address
) {
  const read = { address, abi: indexBasketAbi } as const;
  const [supply, shares, pending, totalDeposited, cash] = await Promise.all([
    client.readContract({ ...read, functionName: "totalSupply" }),
    wallet
      ? client.readContract({
          ...read,
          functionName: "balanceOf",
          args: [wallet],
        })
      : 0n,
    client.readContract({ ...read, functionName: "pendingUsdc" }),
    client.readContract({ ...read, functionName: "totalDeposited" }),
    client.readContract({
      address: TEST_MARKET.usdc,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [address],
    }),
  ]);
  const tokens = await chain.tokens();
  const holdings = await Promise.all(
    symbols.map(async symbol => {
      const token = tokens.get(marketSymbol(symbol));
      if (!token) return { units: 0n };
      const units = await chain.balance(token, address);
      const pool = units ? await chain.pool(token) : undefined;
      return { units, pool };
    })
  );
  const worth = basketWorth(cash, pending, holdings);
  return { shares, supply, worth, totalDeposited };
}

// The person's deposits that are not shares yet: waiting for a round, or priced and waiting to be collected
export async function readDeposits(
  client: InvestClient,
  address: Address,
  wallet: Address
) {
  const read = { address, abi: indexBasketAbi } as const;
  const current = await client.readContract({
    ...read,
    functionName: "currentEpoch",
  });
  const first = Math.max(0, Number(current) - MOST_EPOCHS);
  const epochs = Array.from({ length: Number(current) - first + 1 }, (_, i) =>
    BigInt(first + i)
  );
  const amounts = await Promise.all(
    epochs.map(epoch =>
      client.readContract({
        ...read,
        functionName: "deposited",
        args: [epoch, wallet],
      })
    )
  );
  const mine = epochs
    .map((epoch, i) => ({ epoch, amount: amounts[i]! }))
    .filter(({ amount }) => amount > 0n);
  return Promise.all(
    mine.map(async deposit => {
      const rate = await client.readContract({
        ...read,
        functionName: "epochRate",
        args: [deposit.epoch],
      });
      return { ...deposit, isPriced: rate > 0n };
    })
  );
}

export function positionOf({ shares, supply, worth }: Held) {
  return {
    hasShares: shares > 0n,
    value: partOfWorth(shares, supply, worth),
  };
}
