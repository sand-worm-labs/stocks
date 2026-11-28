import { type Address, encodeFunctionData } from "viem"

import { faucetAbi } from "./abi"

// What to send the faucet to claim one stock, or several at once (each under its own cooldown)
export function claimCall(faucet: Address, tokens: Address[]): { to: Address; data: `0x${string}` } {
  const [only] = tokens
  if (tokens.length === 1 && only)
    return { to: faucet, data: encodeFunctionData({ abi: faucetAbi, functionName: "claim", args: [only] }) }
  return { to: faucet, data: encodeFunctionData({ abi: faucetAbi, functionName: "claimMany", args: [tokens] }) }
}
