import type { PublicClient } from "viem"
import { log } from "../../common/log.js"
import type { ScanConfig } from "../../core/config/scan.config.js"
import { readPoolCreations } from "../../infrastructure/base-mainnet/pool-creations.js"
import { findCandidates, lowercase } from "./find-candidates.js"
import { measureCandidates } from "./measure-pools.js"
import { readStocksFile, withMorePools, writeStocksFile } from "./stocks-file.js"

// Starts at the latest block and, every few seconds, reads the pools made since: each one that holds a stock is measured and added to the stocks file.
// Nothing before the start is looked at, so this finds new pools only; `pnpm scan-pools` without SCAN_WATCH reads the past.
export async function watchStocks(config: ScanConfig, client: PublicClient): Promise<never> {
  const stocks = await readStocksFile(config.stocksFile)
  const addresses = new Set(stocks.filter((stock) => config.isScanningAll || stock.apiPool === null).map(({ address }) => lowercase(address)))
  let lastRead = await client.getBlockNumber()
  log(`watching ${addresses.size} stocks from block ${lastRead}`)

  while (true) {
    await sleep(config.watchSeconds * 1000)
    const head = await client.getBlockNumber()
    if (head <= lastRead) continue

    const creations = await readPoolCreations(client, lastRead + 1n, head, config.logRange)
    lastRead = head
    const candidates = findCandidates(creations, addresses)
    if (candidates.length === 0) continue

    const { block, pools } = await measureCandidates(client, candidates)
    const latest = await readStocksFile(config.stocksFile)
    const reach = { block, fromBlock: lastRead, reachesStart: false }
    const results = latest.map((stock) => {
      const found = pools.get(lowercase(stock.address))
      return found ? withMorePools(stock, reach, found) : stock
    })
    await writeStocksFile(config.stocksFile, results)
    for (const [stock, found] of pools) log(`${stock}: ${found.length} new pool(s), deepest ${found[0]?.pairedWith} ${found[0]?.depthUsd ?? "unpriced"}`)
  }
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}
