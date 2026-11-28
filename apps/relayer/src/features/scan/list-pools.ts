import type { Address, PublicClient } from "viem"
import { EXCHANGES, type Creation } from "../../infrastructure/base-mainnet/exchanges.js"

// The pools of every exchange that keeps a list of them, as they stand, whenever they were made
export async function listPools(client: PublicClient, tokens: Set<Address>): Promise<Creation[]> {
  const lists = await Promise.all(EXCHANGES.map((exchange) => exchange.listPools?.(client, tokens) ?? []))
  return lists.flat()
}
