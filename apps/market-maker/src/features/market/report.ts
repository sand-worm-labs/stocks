// What the market maker says of itself every so often: what it is keeping, how well, and how long its ETH will last
export type Snapshot = {
  at: Date
  uptimeSeconds: number
  pools: number
  // Pools further from their price than the tolerance, when the report was made
  apart: number
  rounds: number
  // Pools the keeper found drifted, and trades it sent for them, since it started
  drifted: number
  trades: number
  // The market maker's account: what it had when it started and what it has now, in wei
  balanceAtStart: bigint
  balanceNow: bigint
}

const WEI_PER_ETH = 10n ** 18n

const eth = (wei: bigint) => (Number(wei) / Number(WEI_PER_ETH)).toFixed(6)

// How many more trades the ETH left would pay for, at what the trades so far have cost on average; nothing to say until there has been a trade
export function tradesLeft({ balanceAtStart, balanceNow, trades }: Snapshot): number | undefined {
  const spent = balanceAtStart - balanceNow
  if (trades === 0 || spent <= 0n) return undefined
  return Math.floor(Number(balanceNow) / (Number(spent) / trades))
}

export function formatDuration(seconds: number): string {
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h`
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

// One line a person can read in a log
export function formatReport(snapshot: Snapshot): string {
  const left = tradesLeft(snapshot)
  const runway = left === undefined ? "" : `, enough for about ${left.toLocaleString()} more trades`
  return [
    `report: up ${formatDuration(snapshot.uptimeSeconds)}`,
    `${snapshot.pools} pools, ${snapshot.apart} off their price`,
    `${snapshot.rounds} rounds, ${snapshot.drifted} pools traded back in ${snapshot.trades} trades`,
    `${eth(snapshot.balanceNow)} ETH left (${eth(snapshot.balanceAtStart - snapshot.balanceNow)} spent)${runway}`,
  ].join("  |  ")
}

// The same, for a file another tool can read
export function reportAsJson(snapshot: Snapshot): string {
  return JSON.stringify(
    {
      at: snapshot.at.toISOString(),
      uptimeSeconds: snapshot.uptimeSeconds,
      pools: snapshot.pools,
      apart: snapshot.apart,
      rounds: snapshot.rounds,
      drifted: snapshot.drifted,
      trades: snapshot.trades,
      balanceEth: eth(snapshot.balanceNow),
      spentEth: eth(snapshot.balanceAtStart - snapshot.balanceNow),
      tradesLeft: tradesLeft(snapshot) ?? null,
    },
    null,
    2
  )
}
