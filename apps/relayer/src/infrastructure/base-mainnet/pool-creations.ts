import type { PublicClient } from "viem"
import { mapInBatches } from "../../common/batches.js"
import { EXCHANGES, type Creation } from "./exchanges.js"

// A few at a time, so the public RPC is not asked for the whole history at once
const RANGES_AT_ONCE = 3
const ATTEMPTS = 4

// Every pool made on any listed exchange between two blocks
export async function readPoolCreations(client: PublicClient, fromBlock: bigint, toBlock: bigint, logRange: bigint, onRange?: (done: number, total: number) => void): Promise<Creation[]> {
  const ranges = rangesBetween(fromBlock, toBlock, logRange)
  let done = 0
  const found = await mapInBatches(ranges, RANGES_AT_ONCE, async ([from, to]) => {
    const creations = await readRange(client, from, to)
    onRange?.(++done, ranges.length)
    return creations
  })
  return found.flat()
}

// The widest range of blocks an RPC answers eth_getLogs for differs by provider, so the caller says it
export function rangesBetween(fromBlock: bigint, toBlock: bigint, logRange: bigint): [bigint, bigint][] {
  const ranges: [bigint, bigint][] = []
  for (let from = fromBlock; from <= toBlock; from += logRange) {
    const to = from + logRange - 1n
    ranges.push([from, to < toBlock ? to : toBlock])
  }
  return ranges
}

async function readRange(client: PublicClient, fromBlock: bigint, toBlock: bigint): Promise<Creation[]> {
  for (let attempt = 1; ; attempt++) {
    try {
      const perExchange = await Promise.all(EXCHANGES.map((exchange) => exchange.creationsBetween(client, fromBlock, toBlock)))
      return perExchange.flat()
    } catch (error) {
      if (attempt === ATTEMPTS) throw error
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt))
    }
  }
}
