import type { Node, Strategy } from "@/types/strategy";

import type { BlockDisplay, Chip } from "./types";
import { describeCondition, describeIndicator } from "../describe";

type NodeOf<Type extends Node["type"]> = Extract<Node, { type: Type }>;

const WEIGHTING = {
  equal: "Split equally",
  specified: "Shares set by you",
  "inverse-volatility": "Steadier gets more",
} as const;

const WEIGHT_TYPE = {
  equal: "Equal weight",
  specified: "Set weights",
  "inverse-volatility": "Inverse volatility",
} as const;

const formatPercent = (share: number) => `${Math.round(share * 100)}%`;
const toPercentPoints = (share: number) => Math.round(share * 1000) / 10;

// A spec is what the strategy is made again from, so a field it doesn't have is left out rather than kept as undefined
export const dropUndefined = <T extends object>(spec: T): T =>
  Object.fromEntries(
    Object.entries(spec).filter(([, value]) => value !== undefined)
  ) as T;

export const startDisplay = ({ name, schedule }: Strategy): BlockDisplay => ({
  block: "start",
  title: name,
  detail: `Looks again ${schedule}`,
  spec: { type: "start", name, schedule },
});

export function toAssetDisplay({
  symbol,
  side,
  via,
}: NodeOf<"asset">): BlockDisplay {
  return {
    block: "asset",
    title: symbol,
    detail: describeAsset(side, via),
    spec: dropUndefined({ type: "asset" as const, symbol, side, via }),
  };
}

function describeAsset(
  side: NodeOf<"asset">["side"],
  via: NodeOf<"asset">["via"]
) {
  if (side === "short") return "Short, through a perp";
  if (via === "perp") return "Hold, through a perp";
  return "Buy and hold";
}

export const toCashDisplay = (): BlockDisplay => ({
  block: "cash",
  title: "Cash",
  detail: "Wait in USDC",
  spec: { type: "cash" },
});

export function filterDisplay({
  type,
  pick,
  count,
  by,
  from,
  weighting,
  days,
}: NodeOf<"filter">): BlockDisplay {
  return {
    block: "filter",
    title: from.length
      ? `${pick === "top" ? "Best" : "Worst"} ${count} by ${describeIndicator(by)}`
      : "No stocks yet",
    detail: !from.length
      ? "Say what to invest in"
      : weighting === "inverse-volatility"
        ? "Steadier gets more"
        : "Held equally",
    weightType: WEIGHT_TYPE[weighting ?? "equal"],
    chips: from.map(symbol => ({ symbol })),
    spec: dropUndefined({ type, pick, count, by, from, weighting, days }),
  };
}

export function groupDisplay(node: NodeOf<"group">): BlockDisplay {
  return {
    block: "group",
    title: node.name ?? "Group",
    detail: WEIGHTING[node.weighting],
    weightType: WEIGHT_TYPE[node.weighting],
    spec: dropUndefined({
      type: "group" as const,
      name: node.name,
      weighting: node.weighting,
      days: node.days,
    }),
  };
}

// How much of a group each child holds, when the group sets the shares itself: as words for a line, and as points to keep
export function computeShares(node: NodeOf<"group">) {
  const total = node.children.reduce(
    (sum, { weight }) => sum + Math.max(weight ?? 0, 0),
    0
  );
  const computeFraction = (weight?: number) =>
    node.weighting === "specified" && total > 0
      ? Math.max(weight ?? 0, 0) / total
      : undefined;

  return {
    label: (weight?: number) => {
      const fraction = computeFraction(weight);
      return fraction === undefined ? undefined : formatPercent(fraction);
    },
    points: (weight?: number) => {
      const fraction = computeFraction(weight);
      return fraction === undefined ? undefined : toPercentPoints(fraction);
    },
  };
}

// A group of nothing but stocks is drawn as one box with a tag for each, rather than a box for each
export function groupChips(
  node: NodeOf<"group">,
  shares: ReturnType<typeof computeShares>
): Chip[] {
  return node.children.map(({ node: child, weight }) => ({
    symbol: child.type === "asset" ? child.symbol : "",
    note: shares.label(weight),
    percent: shares.points(weight),
  }));
}

export function rebalanceDisplay(node: NodeOf<"rebalance">): BlockDisplay {
  const drift = Math.round(node.drift * 100);
  return {
    block: "rebalance",
    title: "Rebalance",
    detail: `Back to target past ${drift} ${drift === 1 ? "point" : "points"}, checked ${node.every}`,
    spec: { type: "rebalance", drift: node.drift, every: node.every },
  };
}

export const toIfDisplay = ({ condition }: NodeOf<"if">): BlockDisplay => ({
  block: "if",
  title: "If",
  detail: describeCondition(condition),
  spec: { type: "if", condition },
});
