import { z } from "zod"
import { flag } from "./env.js"

const configSchema = z.object({
  // Needs eth_getLogs over 50,000 blocks; https://base-rpc.publicnode.com does
  MAINNET_RPC_URL: z.string().url(),
  STOCKS_FILE: z.string().default("deployments/base-mainnet/stocks.json"),
  // true scans every stock; by default only the ones DexScreener found no pool for
  SCAN_ALL: flag("false"),
  // Where to start reading pool creations: a block number, or "latest" to look only at pools made from now on. By default from the first stock's mint.
  SCAN_FROM_BLOCK: z.union([z.literal("latest"), z.coerce.bigint()]).optional(),
  // true starts at the latest block and keeps watching: each pool made from now on that holds a stock is added to the file as it appears
  SCAN_WATCH: flag("false"),
  SCAN_WATCH_SECONDS: z.coerce.number().positive().default(10),
  // How many blocks one eth_getLogs asks for. A public RPC takes about 50,000; Alchemy's free plan takes 10.
  SCAN_LOG_RANGE: z.coerce.bigint().positive().default(50_000n),
})

export type ScanConfig = {
  mainnetRpcUrl: string
  stocksFile: string
  isScanningAll: boolean
  fromBlock: bigint | "latest" | undefined
  logRange: bigint
  isWatching: boolean
  watchSeconds: number
}

export function readScanConfig(env: NodeJS.ProcessEnv): ScanConfig {
  const parsed = configSchema.parse(env)
  return { mainnetRpcUrl: parsed.MAINNET_RPC_URL, stocksFile: parsed.STOCKS_FILE, isScanningAll: parsed.SCAN_ALL, fromBlock: parsed.SCAN_FROM_BLOCK, logRange: parsed.SCAN_LOG_RANGE, isWatching: parsed.SCAN_WATCH, watchSeconds: parsed.SCAN_WATCH_SECONDS }
}
