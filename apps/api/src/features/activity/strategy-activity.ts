import { formatAmount } from "@/common/utils/format";
import { getLedger } from "@/features/money/ledger";
import type { Activity } from "@/features/activity/types/activity.types";
import { LEDGER_KIND } from "@/features/money/trade.constants";
import type {
  LedgerLine,
  StrategyEvent,
  StrategyRecord,
} from "@/features/strategies/types/strategy-record";

// A ledger line with what its words need: which strategy, the activity's id, and whether it is how the strategy started
type MoneyLine = {
  line: LedgerLine;
  base: { portfolioId: string };
  id: string;
  isStart: boolean;
};

function toDeposit({ line, base, id, isStart }: MoneyLine): Activity {
  const { usdc, at } = line;
  const words = isStart ? "to start with" : "put in";
  return {
    ...base,
    id,
    kind: "deposit",
    at,
    title: isStart ? "Funded" : "Funds added",
    detail: `${formatAmount(usdc)} USDC ${words}.`,
  };
}

function toWithdrawal({ line, base, id }: MoneyLine): Activity {
  const amount = formatAmount(-line.usdc);
  const where = line.txHash
    ? "back in your wallet"
    : "taken out of the strategy's cash";
  return {
    ...base,
    id,
    kind: "withdrew",
    at: line.at,
    title: "Funds taken out",
    detail: `${amount} USDC ${where}.`,
  };
}

// What the trade cost or fetched. A trade from the wallet pays the pool's fee inside what it spends or gets.
function computeSpend({ kind, usdc, fee = 0, txHash }: LedgerLine) {
  if (txHash) return Math.abs(usdc);
  if (kind === LEDGER_KIND.buy) return -usdc - fee;
  return usdc + fee;
}

function toTrade({ line, base, id }: MoneyLine): Activity[] {
  const { kind, symbol, units = 0, price = 0, fee = 0, at, txHash } = line;
  if (!symbol || (kind !== LEDGER_KIND.buy && kind !== LEDGER_KIND.sell))
    return [];

  const isBuy = kind === LEDGER_KIND.buy;
  const spend = computeSpend(line);
  const verb = isBuy ? "Bought" : "Sold";
  const fetched = isBuy ? "" : `, for ${formatAmount(spend)} USDC`;
  // A trade from the wallet has a transaction to show for it
  const settled = txHash
    ? "Traded from your wallet on Base Sepolia."
    : "Testnet trading: no money moved.";
  const trade = {
    symbol,
    side: kind,
    spend,
    units: Math.abs(units),
    price,
    fee,
    impact: 0,
    tx: txHash ?? "",
  };
  return [
    {
      ...base,
      id,
      kind: isBuy ? "bought" : "sold",
      at,
      title: `${verb} ${symbol}`,
      detail: `${Math.abs(units).toFixed(4)} at ${formatAmount(price)} USDC${fetched}. ${settled}`,
      trade,
    },
  ];
}

// What happened to a strategy's money, from its ledger: money put in, stocks bought and sold, cash taken out. Each trade carries its receipt.
// The first deposit, and what it bought, are how the strategy started, and are shown as that.
function listMoneyActivity(record: StrategyRecord): Activity[] {
  if (record.status !== "live" && record.status !== "closed") return [];
  const base = { portfolioId: record.id };

  return getLedger(record).flatMap((line, i): Activity[] => {
    const id = `${record.id}:ledger:${i}`;
    const moneyLine = { line, base, id, isStart: i === 0 };
    if (line.kind === LEDGER_KIND.deposit) return [toDeposit(moneyLine)];
    if (line.kind === LEDGER_KIND.withdraw) return [toWithdrawal(moneyLine)];
    return toTrade(moneyLine);
  });
}

export function listRecordActivity(record: StrategyRecord): Activity[] {
  const { id, name, brief, events } = record;
  return [
    ...listEventActivity({ id, name, brief, events }),
    ...listMoneyActivity(record),
  ];
}

type Subject = Pick<StrategyRecord, "id" | "name" | "brief" | "events">;
type EventWords = Pick<Activity, "kind" | "title" | "detail" | "action">;

const MOST_IDEA_SHOWN = 90;

function quoteIdea(brief: string) {
  if (brief.length <= MOST_IDEA_SHOWN) return brief;
  return `${brief.slice(0, MOST_IDEA_SHOWN - 3)}…`;
}

// How each thing that happens to a strategy is told
const EVENT_WORDS: Record<
  StrategyEvent["kind"],
  (subject: Subject) => EventWords
> = {
  created: ({ brief }) => ({
    kind: "drafted",
    title: "Strategy drafted",
    detail: `From your idea: “${quoteIdea(brief)}”`,
  }),
  researching: ({ name }) => ({
    kind: "researching",
    title: "Research started",
    detail: `Sandworm is researching ${name}. You don't need to wait: you'll be notified when the report is ready.`,
  }),
  ready: ({ id, name }) => ({
    kind: "ready",
    title: "Your report is ready",
    detail: `The research on ${name} has finished. Read the results, then decide whether to trade.`,
    action: { label: "View results", route: "portfolio", slug: id },
  }),
  live: ({ name }) => ({
    kind: "started",
    title: "Strategy started",
    detail: `${name} is trading.`,
  }),
  closed: ({ name }) => ({
    kind: "closed",
    title: "Strategy closed",
    detail: `${name} was closed: everything was sold and the cash taken out.`,
  }),
};

function listEventActivity(subject: Subject): Activity[] {
  return (subject.events ?? []).map(({ kind, at }): Activity => ({
    portfolioId: subject.id,
    id: `${subject.id}:${kind}:${at}`,
    at,
    ...EVENT_WORDS[kind](subject),
  }));
}
