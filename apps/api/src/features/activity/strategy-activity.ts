import { formatAmount } from "@/common/utils/format";
import { getLedger } from "@/features/money/ledger";
import type { Activity } from "@/features/activity/types/activity.types";
import { LEDGER_KIND } from "@/features/money/trade.constants";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

// What happened to a strategy's money, from its ledger: money put in, stocks bought and sold, cash taken out. Each trade carries its receipt.
// The first deposit, and what it bought, are how the strategy started, and are shown as that.
function listMoneyActivity(record: StrategyRecord): Activity[] {
  if (record.status !== "live" && record.status !== "closed") return [];
  const base = { portfolioId: record.id };

  return getLedger(record).flatMap((line, i): Activity[] => {
    const id = `${record.id}:ledger:${i}`;
    const { kind, symbol, units = 0, price = 0, usdc, fee = 0, at } = line;
    const started = i === 0;
    if (kind === LEDGER_KIND.deposit)
      return [
        {
          ...base,
          id,
          kind: "deposit",
          at,
          title: started ? "Funded" : "Funds added",
          detail: `${formatAmount(usdc)} USDC ${started ? "to start with" : "put in"}.`,
        },
      ];
    if (kind === LEDGER_KIND.withdraw)
      return [
        {
          ...base,
          id,
          kind: "withdrew",
          at,
          title: "Funds taken out",
          detail: line.txHash
            ? `${formatAmount(-usdc)} USDC back in your wallet.`
            : `${formatAmount(-usdc)} USDC taken out of the strategy's cash.`,
        },
      ];
    if (!symbol || (kind !== LEDGER_KIND.buy && kind !== LEDGER_KIND.sell))
      return [];

    const buying = kind === LEDGER_KIND.buy;
    // A trade from the wallet pays the pool's fee inside what it spends or gets, and has a transaction to show for it
    const isOnChain = Boolean(line.txHash);
    const spend = isOnChain
      ? Math.abs(usdc)
      : buying
        ? -usdc - fee
        : usdc + fee;
    const settled = isOnChain
      ? "Traded from your wallet on Base Sepolia."
      : "Testnet trading: no money moved.";
    return [
      {
        ...base,
        id,
        kind: buying ? "bought" : "sold",
        at,
        title: `${buying ? "Bought" : "Sold"} ${symbol}`,
        detail: `${Math.abs(units).toFixed(4)} at ${formatAmount(price)} USDC${buying ? "" : ", for " + formatAmount(spend) + " USDC"}. ${settled}`,
        trade: {
          symbol,
          side: kind,
          spend,
          units: Math.abs(units),
          price,
          fee,
          impact: 0,
          tx: line.txHash ?? "",
        },
      },
    ];
  });
}

export function listRecordActivity(record: StrategyRecord): Activity[] {
  const { id, name, brief, events } = record;
  return [
    ...listEventActivity({ id, name, brief, events }),
    ...listMoneyActivity(record),
  ];
}

function listEventActivity({
  id,
  name,
  brief,
  events,
}: Pick<StrategyRecord, "id" | "name" | "brief" | "events">): Activity[] {
  const base = { portfolioId: id };
  return (events ?? []).map(({ kind, at }): Activity => {
    const key = `${id}:${kind}:${at}`;
    switch (kind) {
      case "created":
        return {
          ...base,
          id: key,
          kind: "drafted",
          at,
          title: "Strategy drafted",
          detail: `From your idea: “${brief.length > 90 ? `${brief.slice(0, 87)}…` : brief}”`,
        };
      case "researching":
        return {
          ...base,
          id: key,
          kind: "researching",
          at,
          title: "Research started",
          detail: `Sandworm is researching ${name}. You don't need to wait: you'll be notified when the report is ready.`,
        };
      case "ready":
        return {
          ...base,
          id: key,
          kind: "ready",
          at,
          title: "Your report is ready",
          detail: `The research on ${name} has finished. Read the results, then decide whether to trade.`,
          action: { label: "View results", route: "portfolio", slug: id },
        };
      case "live":
        return {
          ...base,
          id: key,
          kind: "started",
          at,
          title: "Strategy started",
          detail: `${name} is trading.`,
        };
      case "closed":
        return {
          ...base,
          id: key,
          kind: "closed",
          at,
          title: "Strategy closed",
          detail: `${name} was closed: everything was sold and the cash taken out.`,
        };
    }
  });
}
