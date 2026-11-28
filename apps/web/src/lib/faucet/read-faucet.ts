import { type Address, createPublicClient, erc20Abi, http, type PublicClient } from "viem"

import { FAUCET_CHAIN } from "@/constants/faucet"

import { faucetAbi } from "./abi"
import type { FaucetStock } from "./claim-status"

export type FaucetState = {
  stocks: FaucetStock[]
  amountPerClaim: bigint
  cooldownSeconds: bigint
}

// The client is made once, and shared with whatever waits for a claim to land
export const faucetClient = createPublicClient({ chain: FAUCET_CHAIN, transport: http() }) as PublicClient

// Every stock the faucet has made, with what `account` holds of each and when it last claimed it. Without an account, those are zero.
export async function readFaucet(faucet: Address, account?: Address): Promise<FaucetState> {
  const [count, amountPerClaim, cooldownSeconds] = await Promise.all([
    faucetClient.readContract({ address: faucet, abi: faucetAbi, functionName: "tokenCount" }),
    faucetClient.readContract({ address: faucet, abi: faucetAbi, functionName: "amountPerToken" }),
    faucetClient.readContract({ address: faucet, abi: faucetAbi, functionName: "COOLDOWN" }),
  ])

  const indexes = Array.from({ length: Number(count) }, (_, index) => BigInt(index))
  const addresses = await faucetClient.multicall({
    allowFailure: false,
    contracts: indexes.map((index) => ({
      address: faucet,
      abi: faucetAbi,
      functionName: "tokens" as const,
      args: [index] as const,
    })),
  })

  const stocks = await Promise.all(addresses.map((address) => readStock(faucet, address, account)))
  return { stocks, amountPerClaim, cooldownSeconds }
}

async function readStock(faucet: Address, token: Address, account?: Address): Promise<FaucetStock> {
  const [symbol, name] = await Promise.all([
    faucetClient.readContract({ address: token, abi: erc20Abi, functionName: "symbol" }),
    faucetClient.readContract({ address: token, abi: erc20Abi, functionName: "name" }),
  ])
  if (!account) return { address: token, symbol, name, balance: 0n, lastClaim: 0n }

  const [balance, lastClaim] = await Promise.all([
    faucetClient.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [account] }),
    faucetClient.readContract({ address: faucet, abi: faucetAbi, functionName: "lastClaim", args: [account, token] }),
  ])
  return { address: token, symbol, name, balance, lastClaim }
}
