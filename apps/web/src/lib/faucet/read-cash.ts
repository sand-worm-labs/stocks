import { type Address, erc20Abi } from "viem"

import { cashFaucetAbi } from "./cash-abi"
import { faucetClient } from "./client"

export type CashState = {
  symbol: string
  // What the account holds, in the cash's smallest unit
  balance: bigint
  amountPerClaim: bigint
  cooldownSeconds: bigint
  // When the account last claimed, in seconds; 0 when it never has
  lastClaim: bigint
  // What the faucet has left to give
  remaining: bigint
}

// What the cash faucet gives, what is left in it, and what `account` holds and when it last claimed. Without an account, those are zero.
export async function readCash(faucet: Address, account?: Address): Promise<CashState> {
  const [token, amountPerClaim, cooldownSeconds, remaining] = await Promise.all([
    faucetClient.readContract({ address: faucet, abi: cashFaucetAbi, functionName: "cash" }),
    faucetClient.readContract({ address: faucet, abi: cashFaucetAbi, functionName: "amountPerClaim" }),
    faucetClient.readContract({ address: faucet, abi: cashFaucetAbi, functionName: "COOLDOWN" }),
    faucetClient.readContract({ address: faucet, abi: cashFaucetAbi, functionName: "remaining" }),
  ])
  const symbol = await faucetClient.readContract({ address: token, abi: erc20Abi, functionName: "symbol" })
  if (!account) return { symbol, balance: 0n, amountPerClaim, cooldownSeconds, lastClaim: 0n, remaining }

  const [balance, lastClaim] = await Promise.all([
    faucetClient.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [account] }),
    faucetClient.readContract({ address: faucet, abi: cashFaucetAbi, functionName: "lastClaim", args: [account] }),
  ])
  return { symbol, balance, amountPerClaim, cooldownSeconds, lastClaim, remaining }
}
