import {
  CONDITION_MODE,
  RULE_KIND,
  RULE_STATE,
  RULE_TYPE,
} from "@/constants/rules";
import { BLOCK_WIDTH, INDENT } from "@/lib/strategy/flow/layout";

import { getField } from "./edit";
import { isExit, type RuleReading } from "./readings";
import { explainRule, type RuleSpec, toSpec } from "./spec";
import type { TradingDays } from "./trading-days";

type CheckKind = "checks" | "rule" | "orders";
// Close to a rule's line but not over it
const WATCHING = "watch" as const;

export type CheckState =
  | typeof RULE_STATE.holds
  | typeof WATCHING
  | typeof RULE_STATE.broken;

export type CheckData = {
  kind: CheckKind;
  title: string;
  detail?: string;
  lead?: "Never" | "Only" | "Always";
  state: CheckState;
  // How close to its line a rule is: 1 is on it
  closeness?: number;
  count?: number;
  brokenCount?: number;
  // On the checks, how many exits there are besides, which are drawn apart
  exitCount?: number;
  tag?: string;
  noun?: "rule" | "exit";
  exit?: boolean;
  word?: string;
  // What a rule is, and the number it is set by, so the diagram can be where it is set. `onField` and `onRemove` are there only when it can be.
  ruleType?: RuleSpec["type"];
  // Which rule it is, as there can be several of a kind
  ruleId?: number;
  field?: { value: number; unit: "USDC" | "%" | "$" };
  onField?: (value: number) => void;
  onRemove?: () => void;
  // A trading-days rule is set by its days rather than a number
  schedule?: TradingDays;
  onSchedule?: (rule: TradingDays) => void;
};

type CheckNode = {
  id: string;
  type: "check" | "checks";
  position: { x: number; y: number };
  data: CheckData;
};
type CheckEdge = { id: string; source: string; target: string };

const BAR = 52;
const GAP = 14;
const WATCH = 0.85;

const CHECKS_ID = "checks";
const EXITS_ID = "exits";
export const CHECK_WIDTH = BLOCK_WIDTH;

// What of a rule the diagram needs to let it be set
function getEditor(rule: Parameters<typeof toSpec>[0]) {
  const spec = toSpec(rule);
  if (!spec) return {};
  const schedule = spec.type === RULE_TYPE.schedule ? spec : undefined;
  return {
    ruleType: spec.type,
    ruleId: rule.id,
    field: getField(spec),
    schedule,
  };
}

const toCheckState = (closeness?: number): CheckState =>
  closeness === undefined
    ? RULE_STATE.holds
    : closeness > 1
      ? RULE_STATE.broken
      : closeness >= WATCH
        ? WATCHING
        : RULE_STATE.holds;

const describeOrders = (broken: boolean, approval: boolean) =>
  broken
    ? "Held back until every rule holds"
    : approval
      ? "Placed once you say OK"
      : "Placed once every rule holds";

// Whether a rule that a trade is checked against is broken. An exit past its line is not that: it is sold, not held back.
const hasBrokenRule = (readings: RuleReading[]) =>
  readings.some(
    reading => !isExit(reading) && reading.rule.state === RULE_STATE.broken
  );

export function toChecks(all: RuleReading[], from: string, top: number) {
  // Exits are not checked against on every trade, so they are drawn apart, by `toExits`
  const readings = all.filter(reading => !isExit(reading));
  if (!readings.length)
    return {
      nodes: [] as CheckNode[],
      edges: [] as CheckEdge[],
      bottom: top - GAP,
    };

  const steps: { id: string; indent: number; data: CheckData }[] = [
    {
      id: CHECKS_ID,
      indent: 1,
      data: {
        kind: "checks",
        title: "Every trade is checked",
        detail: "Against each rule below. All must hold.",
        state: hasBrokenRule(readings) ? RULE_STATE.broken : RULE_STATE.holds,
        count: readings.length,
        exitCount: all.length - readings.length,
        brokenCount: readings.filter(
          ({ rule }) => rule.state === RULE_STATE.broken
        ).length,
      },
    },
    ...readings.map(({ rule, closeness, reading, waitingUntil }) => {
      const spec = toSpec(rule);
      const near =
        closeness === undefined
          ? undefined
          : `${Math.round(closeness * 100)}% of the way to its limit`;
      return {
        id: `${CHECKS_ID}.${rule.id}`,
        indent: 2,
        data: {
          kind: "rule" as const,
          title:
            rule.mode === CONDITION_MODE.never
              ? rule.label.replace(/^No trading/, "Trade")
              : rule.label,
          // A trading day or a rule about buying says where it stands; the others how near their line they are
          detail:
            rule.kind === RULE_KIND.schedule || rule.trade
              ? reading || near
              : near,
          lead: spec ? explainRule(spec).lead : ("Always" as const),
          state:
            rule.state === RULE_STATE.broken
              ? RULE_STATE.broken
              : waitingUntil
                ? WATCHING
                : toCheckState(closeness),
          word: waitingUntil ? "Waiting" : undefined,
          closeness,
          ...getEditor(rule),
        },
      };
    }),
  ];

  const nodes: CheckNode[] = steps.map(({ id, indent, data }, i) => ({
    id,
    type: data.kind === "checks" ? "checks" : "check",
    position: { x: indent * INDENT, y: top + i * (BAR + GAP) },
    data,
  }));
  const edges: CheckEdge[] = nodes.map(({ id }, i) => ({
    id: `${i === 0 ? from : CHECKS_ID}>${id}`,
    source: i === 0 ? from : CHECKS_ID,
    target: id,
  }));

  return { nodes, edges, bottom: top + nodes.length * (BAR + GAP) - GAP };
}

export function toExits(all: RuleReading[], from: string, top: number) {
  const readings = all.filter(isExit);
  if (!readings.length)
    return {
      nodes: [] as CheckNode[],
      edges: [] as CheckEdge[],
      bottom: top - GAP,
    };

  const steps: { id: string; indent: number; data: CheckData }[] = [
    {
      id: EXITS_ID,
      indent: 1,
      data: {
        kind: "checks",
        title: "Exits",
        detail: "Watched on the whole portfolio, apart from trades.",
        state: RULE_STATE.holds,
        count: readings.length,
        tag: "Exits",
        noun: "exit",
        exit: true,
      },
    },
    ...readings.map(({ rule, closeness }) => {
      // A date or a condition is reached with no line to be past, so the rule's own state counts too
      const triggered =
        rule.state === RULE_STATE.broken ||
        (closeness !== undefined && closeness > 1);
      return {
        id: `${EXITS_ID}.${rule.id}`,
        indent: 2,
        data: {
          kind: "rule" as const,
          title: rule.label,
          detail: triggered
            ? "Reached: time to sell"
            : closeness === undefined
              ? undefined
              : `${Math.round(closeness * 100)}% of the way to selling`,
          lead: "Always" as const,
          state: triggered
            ? WATCHING
            : toCheckState(closeness) === WATCHING
              ? WATCHING
              : RULE_STATE.holds,
          word: triggered ? "Sell now" : "Watching",
          exit: true,
          closeness,
          ...getEditor(rule),
        },
      };
    }),
  ];

  const nodes: CheckNode[] = steps.map(({ id, indent, data }, i) => ({
    id,
    type: data.kind === "checks" ? "checks" : "check",
    position: { x: indent * INDENT, y: top + i * (BAR + GAP) },
    data,
  }));
  const edges: CheckEdge[] = nodes.map(({ id }, i) => ({
    id: `${i === 0 ? from : EXITS_ID}>${id}`,
    source: i === 0 ? from : EXITS_ID,
    target: id,
  }));

  return { nodes, edges, bottom: top + nodes.length * (BAR + GAP) - GAP };
}

export function toOrders(readings: RuleReading[], from: string, top: number) {
  const broken = hasBrokenRule(readings);
  const approval = readings.some(
    ({ rule }) => rule.kind === RULE_KIND.approval
  );
  const waitingUntil = readings.find(
    reading => reading.waitingUntil
  )?.waitingUntil;
  const isWaiting = !broken && Boolean(waitingUntil);
  const node: CheckNode = {
    id: "orders",
    type: "check",
    position: { x: INDENT, y: top },
    data: {
      kind: "orders",
      title: "Orders go out",
      detail: isWaiting
        ? `Buys wait for ${waitingUntil}`
        : describeOrders(broken, approval),
      state: broken
        ? RULE_STATE.broken
        : isWaiting
          ? WATCHING
          : RULE_STATE.holds,
      word: isWaiting ? "Waiting" : undefined,
    },
  };
  return {
    node,
    edge: { id: `${from}>orders`, source: from, target: "orders" } as CheckEdge,
    bottom: top + BAR,
  };
}
