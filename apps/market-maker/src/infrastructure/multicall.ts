import type { Abi, Address, PublicClient } from "viem"
import { inBatches, mapInBatches } from "../common/batches.js"

// Multicall3 is at the same address on every chain; it answers many reads in one request
export const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11"

export type Read = { address: Address; abi: Abi; functionName: string; args?: readonly unknown[] }

// How many reads go into one request, and how many requests are open at once, so a public RPC is not asked for tens of thousands of reads together
const READS_PER_REQUEST = 500
const REQUESTS_AT_ONCE = 3

// A read's answer as a number of the chain's units: what is not one (a failed read) counts as nothing
export const asBigint = (answer: unknown): bigint => (typeof answer === "bigint" ? answer : 0n)

// One answer for each read, in order, all at `blockNumber` when it is given; a read that failed is undefined. The answers are typed by the ABI each read
// names, which is not known here, so the caller checks what it gets.
export async function readEach(client: PublicClient, reads: Read[], blockNumber?: bigint): Promise<unknown[]> {
  const answers = await mapInBatches(inBatches(reads, READS_PER_REQUEST), REQUESTS_AT_ONCE, async (batch) => {
    const results = await client.multicall({ multicallAddress: MULTICALL3, allowFailure: true, batchSize: 0, blockNumber, contracts: batch })
    return results.map((result) => (result.status === "success" ? result.result : undefined))
  })
  return answers.flat()
}
