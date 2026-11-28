import { z } from "zod"
import type { StocksApi } from "../../infrastructure/stocks-api/stocks-api.js"

// "true" or "false" in the environment, a boolean in the code
export function flag(fallback: "true" | "false") {
  return z
    .enum(["true", "false"])
    .default(fallback)
    .transform((value) => value === "true")
}

export function runMode(isDryRun: boolean): string {
  return isDryRun ? "dry run, nothing is sent" : "live"
}

// The Stocks API, where the stocks and their prices are found
export const stocksApiEnvSchema = z.object({
  STOCKS_API_URL: z.string().url().optional(),
  STOCKS_API_KEY: z.string().min(1).optional(),
})

export function stocksApiOf(env: z.infer<typeof stocksApiEnvSchema>): StocksApi | undefined {
  if (!env.STOCKS_API_URL || !env.STOCKS_API_KEY) return undefined
  return { url: env.STOCKS_API_URL.replace(/\/$/, ""), key: env.STOCKS_API_KEY }
}

export function requireStocksApi(api: StocksApi | undefined): StocksApi {
  if (!api) throw new Error("STOCKS_API_URL and STOCKS_API_KEY are needed to find the stocks")
  return api
}
