import type { Abi, Address, PublicClient } from "viem"
import { inBatches, mapInBatches } from "../../common/batches.js"
import { isAddress } from "../../common/hex.schema.js"
import { AERODROME_CL_FACTORIES, MULTICALL3 } from "./base-mainnet.constants.js"
import { mainnetShapeAbi, slipstreamFactoryAbi } from "./mainnet.abis.js"

// How many reads go into one request, and how many requests are open at once, so a public RPC is not asked for tens of thousands of reads together
const READS_PER_REQUEST = 500
const REQUESTS_AT_ONCE = 3

// What the pool says about itself; the exchange adds what it makes of every pool
export type ListedPool = {
  id: Address
  token0: Address
  token1: Address
  tickSpacing: number
  fee: undefined
  hooks: undefined
  block: undefined
  createdBy: Address
}

type Read = { address: Address; abi: Abi; functionName: string; args?: readonly unknown[] }

// Every Slipstream pool of every Aerodrome factory that holds one of the tokens, read as the chain stands now. The factories list their pools, which
// no event query can do for a pool made before the history a node keeps.
export async function listSlipstreamPools(client: PublicClient, tokens: Set<Address>): Promise<ListedPool[]> {
  const perFactory = await Promise.all(AERODROME_CL_FACTORIES.map((factory) => listFactory(client, factory, tokens)))
  return perFactory.flat()
}

async function listFactory(client: PublicClient, factory: Address, tokens: Set<Address>): Promise<ListedPool[]> {
  const count = await client.readContract({ address: factory, abi: slipstreamFactoryAbi, functionName: "allPoolsLength" })
  const indexes = Array.from({ length: Number(count) }, (_, index) => BigInt(index))
  const listed = await readAll(client, indexes, (index) => ({ address: factory, abi: slipstreamFactoryAbi, functionName: "allPools", args: [index] }))
  const pools = listed.filter(isAddressValue)

  const token0s = await readAll(client, pools, (address) => ({ address, abi: mainnetShapeAbi, functionName: "token0" }))
  const token1s = await readAll(client, pools, (address) => ({ address, abi: mainnetShapeAbi, functionName: "token1" }))
  const holding = pools.flatMap((pool, index) => {
    const token0 = token0s[index]
    const token1 = token1s[index]
    if (!isAddressValue(token0) || !isAddressValue(token1)) return []
    const holdsOne = tokens.has(lowercase(token0)) || tokens.has(lowercase(token1))
    return holdsOne ? [{ pool, token0, token1 }] : []
  })

  const spacings = await readAll(client, holding, ({ pool }) => ({ address: pool, abi: mainnetShapeAbi, functionName: "tickSpacing" }))
  return holding.map(({ pool, token0, token1 }, index) => ({
    id: pool,
    token0,
    token1,
    tickSpacing: Number(spacings[index] ?? 0),
    fee: undefined,
    hooks: undefined,
    block: undefined,
    createdBy: factory,
  }))
}

function isAddressValue(value: unknown): value is Address {
  return typeof value === "string" && isAddress(value)
}

function lowercase(address: Address): Address {
  return address.toLowerCase() as Address
}

// One answer for each input, in order; a read that failed is undefined. The answers are typed by the ABI a caller names, which is not known here.
async function readAll<I>(client: PublicClient, inputs: I[], readOf: (input: I) => Read): Promise<unknown[]> {
  const answers = await mapInBatches(inBatches(inputs, READS_PER_REQUEST), REQUESTS_AT_ONCE, async (batch) => {
    const results = await client.multicall({ multicallAddress: MULTICALL3, batchSize: 0, contracts: batch.map(readOf) })
    return results.map((result) => (result.status === "success" ? result.result : undefined))
  })
  return answers.flat()
}
