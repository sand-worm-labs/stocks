import { formatPercent } from "@/common/utils/format";
import { planRebalance } from "@/features/strategies/trading/rebalance";
import type { Stock } from "@/features/market/types/market.types";
import { computeStanding, priceOf } from "@/features/money/standing";
import { type PoolPrices, priceStocks } from "@/features/money/venue-prices";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

// Something the person, or the agent they gave the strategy to, should look at. `tool` is the MCP tool that does it, when there is one.
export type Attention = {
  kind:
    | "rules-to-confirm"
    | "research-waiting"
    | "research-failed"
    | "ready-to-start"
    | "over-cap"
    | "drifted"
    | "revision-ready"
    | "stale-research";
  text: string;
  tool?: string;
};

// How old a strategy's research may be, while it trades, before it is worth doing again: prices and pools move
export const STALE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type Priced = Pick<Stock, "symbol" | "name" | "price">;

// What needs doing on a strategy, worked out from where it is and what it holds. Nothing here is a guess: each line is a state the strategy is
// in, so an agent that starts with no memory of the strategy can be told what to do next.
export function findAttention(
  record: StrategyRecord,
  stocks: Priced[],
  now = new Date()
): Attention[] {
  if (record.status === "draft") return draftAttention(record);
  if (record.status === "live")
    return [
      ...findLiveAttention(record, stocks),
      ...findStaleAttention(record, now),
    ];
  return [];
}

function draftAttention({
  stage,
  research,
  basedOn,
}: StrategyRecord): Attention[] {
  if (stage === "rules")
    return [
      {
        kind: "rules-to-confirm",
        text: "Its rules are waiting to be read and confirmed.",
        tool: "confirm_rules",
      },
    ];
  if (stage === "ready" && basedOn) {
    return [
      {
        kind: "revision-ready",
        text: `Its research is done. Compare it with ${basedOn.name}, then switch to it or leave it.`,
        tool: "compare_revision",
      },
    ];
  }
  if (stage === "ready")
    return [
      {
        kind: "ready-to-start",
        text: "Its research is done. The person can buy it in the app, where their wallet signs the purchase.",
      },
    ];
  if (research?.error)
    return [
      {
        kind: "research-failed",
        text: `The research stopped: ${research.error}`,
        tool: "retry_research",
      },
    ];
  // Sandworm's own run finishes by itself; only an agent from outside is waited on
  if (research?.runner === "agent")
    return [
      {
        kind: "research-waiting",
        text: "Its research is waiting for an agent to do it and hand it back.",
        tool: "submit_research",
      },
    ];
  return [];
}

// What has drifted from where the rules want it. Only a strategy that trades on testnet can be put right from here, so that is the only one that
// is pointed at the tool that does it.
function findLiveAttention(
  record: StrategyRecord,
  stocks: Priced[]
): Attention[] {
  const quote = priceOf(stocks);
  const plan = planRebalance(record, quote);
  const tool =
    record.funding?.mode === "testnet" ? "preview_rebalance" : undefined;
  const over = plan.positions.filter(({ isOverCap }) => isOverCap);
  const drifted = plan.positions.filter(
    ({ isOutOfBand, isOverCap }) => isOutOfBand && !isOverCap
  );

  return [
    ...over.map(({ symbol, weight }) => ({
      kind: "over-cap" as const,
      text: `${symbol} is ${formatPercent(weight)} of it, over its ${formatPercent(plan.cap ?? 1)} cap.`,
      tool,
    })),
    ...(drifted.length
      ? [
          {
            kind: "drifted" as const,
            text: `${drifted.map(({ symbol }) => symbol).join(", ")} ${drifted.length === 1 ? "has" : "have"} drifted more than ${formatPercent(plan.drift)} from ${drifted.length === 1 ? "its" : "their"} share.`,
            tool,
          },
        ]
      : []),
  ];
}

function findStaleAttention(
  { events, research }: StrategyRecord,
  now: Date
): Attention[] {
  const doneAt = events.findLast(({ kind }) => kind === "ready")?.at;
  if (!doneAt || !research?.result) return [];
  const days = Math.floor((now.getTime() - Date.parse(doneAt)) / DAY_MS);
  if (days < STALE_DAYS) return [];
  return [
    {
      kind: "stale-research",
      text: `Its research is ${days} days old, so its results are of older prices. Test it again on today's.`,
      tool: "revise_strategy",
    },
  ];
}

// A strategy in a few lines, for an agent that doesn't need everything `report` gives: where it is, what it is worth, how it is spread, what to do next
export function summarizeStatus(
  record: StrategyRecord,
  stocks: Priced[],
  now = new Date()
) {
  const { id, name, status, stage, funding, startedAt, research, basedOn } =
    record;
  const attention = findAttention(record, stocks, now);
  const base = {
    id,
    name,
    status,
    stage,
    basedOn: basedOn && {
      id: basedOn.id,
      name: basedOn.name,
      number: basedOn.number,
    },
    attention,
  };
  if (status !== "live") {
    const running = research?.progress?.find(
      ({ state }) => state === "running"
    )?.label;
    return {
      ...base,
      research: research && {
        runner: research.runner,
        error: research.error,
        step: running,
      },
    };
  }

  const { value, invested, change, cash, positions } = computeStanding(
    record,
    stocks
  );
  return {
    ...base,
    mode: funding?.mode,
    startedAt,
    // Weights and changes are fractions of the whole strategy and of what was paid: 0.35 is 35%
    standing: {
      value,
      invested,
      change,
      cash,
      positions: positions.map(({ symbol, weight, change: moved }) => ({
        symbol,
        weight,
        change: moved,
      })),
    },
  };
}

// Which of a person's strategies need something, and how many they have, for the first thing an agent asks when it starts
export function findAttentionAcross(
  records: StrategyRecord[],
  stocks: Priced[],
  now = new Date(),
  pools: PoolPrices = {}
) {
  const open = records.filter(
    ({ status }) => status === "draft" || status === "live"
  );
  const needing = open
    .map(record => ({
      id: record.id,
      name: record.name,
      status: record.status,
      stage: record.stage,
      attention: findAttention(record, priceStocks(record, stocks, pools), now),
    }))
    .filter(({ attention }) => attention.length > 0);
  return { total: open.length, needing };
}
