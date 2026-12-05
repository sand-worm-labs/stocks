import { type Address, erc20Abi } from "viem";

import { testnetClient } from "@/services/web3/testnet-client";

import { cashFaucetAbi } from "@/contracts/cash-abi";

export type CashState = {
  symbol: string;
  // What the account holds, in the cash's smallest unit
  balance: bigint;
  amountPerClaim: bigint;
  cooldownSeconds: bigint;
  // When the account last claimed, in seconds; 0 when it never has
  lastClaim: bigint;
  // What the faucet has left to give
  remaining: bigint;
};

// What the cash faucet gives, what is left in it, and what `account` holds and when it last claimed. Without an account, those are zero.
export async function readCash(
  faucet: Address,
  account?: Address
): Promise<CashState> {
  const [token, amountPerClaim, cooldownSeconds, remaining] = await Promise.all(
    [
      testnetClient.readContract({
        address: faucet,
        abi: cashFaucetAbi,
        functionName: "cash",
      }),
      testnetClient.readContract({
        address: faucet,
        abi: cashFaucetAbi,
        functionName: "amountPerClaim",
      }),
      testnetClient.readContract({
        address: faucet,
        abi: cashFaucetAbi,
        functionName: "COOLDOWN",
      }),
      testnetClient.readContract({
        address: faucet,
        abi: cashFaucetAbi,
        functionName: "remaining",
      }),
    ]
  );
  const symbol = await testnetClient.readContract({
    address: token,
    abi: erc20Abi,
    functionName: "symbol",
  });
  if (!account)
    return {
      symbol,
      balance: 0n,
      amountPerClaim,
      cooldownSeconds,
      lastClaim: 0n,
      remaining,
    };

  const [balance, lastClaim] = await Promise.all([
    testnetClient.readContract({
      address: token,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [account],
    }),
    testnetClient.readContract({
      address: faucet,
      abi: cashFaucetAbi,
      functionName: "lastClaim",
      args: [account],
    }),
  ]);
  return {
    symbol,
    balance,
    amountPerClaim,
    cooldownSeconds,
    lastClaim,
    remaining,
  };
}
