// What the faucet says about one stock for the account looking at it
export type FaucetStock = {
  address: `0x${string}`
  symbol: string
  name: string
  // What the account holds, in the token's smallest unit
  balance: bigint
  // When the account last claimed it, in seconds; 0 when it never has
  lastClaim: bigint
}

// The faucet gives each account each stock once a cooldown: a stock never claimed is ready at once
export function readyAt(stock: FaucetStock, cooldownSeconds: bigint): bigint {
  return stock.lastClaim === 0n ? 0n : stock.lastClaim + cooldownSeconds
}

export function isReady(stock: FaucetStock, nowSeconds: bigint, cooldownSeconds: bigint): boolean {
  return nowSeconds >= readyAt(stock, cooldownSeconds)
}

export function readyStocks(stocks: FaucetStock[], nowSeconds: bigint, cooldownSeconds: bigint): FaucetStock[] {
  return stocks.filter((stock) => isReady(stock, nowSeconds, cooldownSeconds))
}

// "3h 20m", or "5m" when it is under an hour
export function waitText(seconds: bigint): string {
  const minutes = Number((seconds + 59n) / 60n)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`
}
