export type Snapshot = {
  at: Date;
  uptimeSeconds: number;
  pools: number;
  apart: number;
  rounds: number;
  drifted: number;
  trades: number;
  balanceAtStart: bigint;
  balanceNow: bigint;
};

const WEI_PER_ETH = 10n ** 18n;

const formatEth = (wei: bigint) =>
  (Number(wei) / Number(WEI_PER_ETH)).toFixed(6);

export function estimateTradesLeft({
  balanceAtStart,
  balanceNow,
  trades,
}: Snapshot): number | undefined {
  const spent = balanceAtStart - balanceNow;
  if (trades === 0 || spent <= 0n) return undefined;
  return Math.floor(Number(balanceNow) / (Number(spent) / trades));
}

export function formatDuration(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function formatReport(snapshot: Snapshot): string {
  const left = estimateTradesLeft(snapshot);
  const runway =
    left === undefined
      ? ""
      : `, enough for about ${left.toLocaleString()} more trades`;
  return [
    `report: up ${formatDuration(snapshot.uptimeSeconds)}`,
    `${snapshot.pools} pools, ${snapshot.apart} off their price`,
    `${snapshot.rounds} rounds, ${snapshot.drifted} pools traded back in ${snapshot.trades} trades`,
    `${formatEth(snapshot.balanceNow)} ETH left (${formatEth(snapshot.balanceAtStart - snapshot.balanceNow)} spent)${runway}`,
  ].join("  |  ");
}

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
      balanceEth: formatEth(snapshot.balanceNow),
      spentEth: formatEth(snapshot.balanceAtStart - snapshot.balanceNow),
      tradesLeft: estimateTradesLeft(snapshot) ?? null,
    },
    null,
    2
  );
}
