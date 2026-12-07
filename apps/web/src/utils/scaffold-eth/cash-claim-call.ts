import { type Address, encodeFunctionData } from "viem";

import { cashFaucetAbi } from "@/contracts/cash-abi";

// What to send the cash faucet to claim
export function buildCashClaimCall(faucet: Address): {
  to: Address;
  data: `0x${string}`;
} {
  return {
    to: faucet,
    data: encodeFunctionData({ abi: cashFaucetAbi, functionName: "claim" }),
  };
}
