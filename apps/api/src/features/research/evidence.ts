import type { ResearchResult } from "./research-result";

// How much the past says for a plan: the checks the notebook ran, each said in a sentence, and the one word they come to. It is the strength
// of past evidence and never a chance of profit. Written by code from the run's numbers, never by whoever researched it.

// What the notebook printed about its checks (see sandworm/honest-cells.ts)
export type EvidenceLine = {
  kind: "evidence";
  days: number;
  // True when the plan is its stocks in equal parts already, so there is only the market to set it against
  plain: boolean;
  heldBack: { days: number; from: string } | null;
  equal: { cagr: number; total: number; maxDrawdown: number } | null;
  latest: {
    days: number;
    from: string;
    strategy: number;
    equal: number | null;
    bench: number;
  } | null;
  regimes: {
    kind: "rising" | "falling" | "flat";
    count: number;
    strategy: number;
    market: number;
  }[];
  nudges: { id: string; ahead: boolean }[];
  tried: number;
  t: number;
  bar: number;
};

export type Evidence = NonNullable<ResearchResult["evidence"]>;
type Check = Evidence["checks"][number];

// What the test made, as the checks need it
type Made = {
  cagr: number;
  benchCagr: number;
  total?: number;
  benchTotal?: number;
  isShort?: boolean;
  maxDrawdown: number;
};

// Two years of trading days. Under that, too little has happened to say either way.
const MIN_DAYS_TO_JUDGE = 504;
// How much a year better counts as better, and how much shallower a worst fall makes up for no more return
const MATERIAL_GAP = 0.01;
const SHALLOWER_BY = 0.05;
// How many of the nudged runs have to stay ahead for a result not to rest on one lucky setting
const NUDGES_AHEAD = 2 / 3;

const CAVEAT =
  "This is how strong the past evidence is, not a chance of profit. These stocks were picked knowing how they have done, so their past flatters them.";

const formatChange = (fraction: number) =>
  `${fraction >= 0 ? "+" : "−"}${Math.abs(fraction * 100).toFixed(1)}%`;

const listCounted = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

const yes = (passed: boolean): Check["passed"] => (passed ? "yes" : "no");

// A test under a year is read over the whole of it, a longer one as a yearly rate
function readReturns(made: Made) {
  if (!made.isShort)
    return { own: made.cagr, market: made.benchCagr, per: " a year" };
  return {
    own: made.total ?? 0,
    market: made.benchTotal ?? 0,
    per: " over the test",
  };
}

function checkMarket(made: Made): Check {
  const { own, market, per } = readReturns(made);
  const gap = own - market;
  const lead =
    Math.abs(gap) < MATERIAL_GAP
      ? "About the same as"
      : gap > 0
        ? "Beat"
        : "Behind";
  return {
    label: "Against the S&P 500",
    passed: yes(gap >= MATERIAL_GAP),
    text: `${lead} just holding it, after costs: ${formatChange(own)} vs ${formatChange(market)}${per}.`,
  };
}

function checkEqualParts(line: EvidenceLine, made: Made): Check {
  const label = "Against the same stocks in equal parts";
  const { equal } = line;
  if (!equal)
    return {
      label,
      passed: "unknown",
      text: "The plan holds its stocks in equal parts already, so it has no rule of its own to judge here.",
    };

  const own = made.isShort ? (made.total ?? 0) : made.cagr;
  const other = made.isShort ? equal.total : equal.cagr;
  const gap = own - other;
  const shallower =
    Math.abs(equal.maxDrawdown) - Math.abs(made.maxDrawdown) >= SHALLOWER_BY;
  const isAhead = gap >= MATERIAL_GAP || (gap > -MATERIAL_GAP && shallower);
  const per = made.isShort ? "" : " a year";
  return {
    label,
    passed: yes(isAhead),
    text: `Your rules made ${formatChange(own)}${per} with a worst fall of ${formatChange(made.maxDrawdown)}; equal parts with no rules made ${formatChange(other)} with ${formatChange(equal.maxDrawdown)}.`,
  };
}

const nameOfOther = (line: EvidenceLine) =>
  line.plain ? "the S&P 500" : "equal parts";

function checkLatest(line: EvidenceLine): Check {
  const label = "The latest part of the period";
  const { latest, heldBack } = line;
  if (!latest)
    return {
      label,
      passed: "unknown",
      text: `The latest ${heldBack?.days ?? 0} trading days, from ${heldBack?.from ?? "then"}, were kept unseen. Run it again without that to see them.`,
    };

  const other = latest.equal ?? latest.bench;
  return {
    label,
    passed: yes(latest.strategy > other),
    text: `Over the latest ${latest.days} trading days it made ${formatChange(latest.strategy)}, against ${formatChange(other)} for ${nameOfOther(line)}.`,
  };
}

function checkNudges(line: EvidenceLine): Check {
  const label = "With settings nudged";
  const ahead = line.nudges.filter(nudge => nudge.ahead).length;
  const total = line.nudges.length;
  if (!total)
    return {
      label,
      passed: "unknown",
      text: "The test is too short to change its settings and run it again.",
    };
  return {
    label,
    passed: yes(ahead / total >= NUDGES_AHEAD),
    text: `Still ahead of ${nameOfOther(line)} in ${ahead} of ${total} runs with a setting changed: a later start, other spacing, doubled costs or moved limits.`,
  };
}

function checkLuck(line: EvidenceLine): Check {
  const { t, bar, tried } = line;
  const after = `after ${listCounted(tried, "variant")} tried`;
  const passed = t >= bar;
  return {
    label: "More than luck",
    passed: yes(passed),
    text: passed
      ? `Its daily lead over ${nameOfOther(line)} is more than luck would likely give, ${after}.`
      : `A lead like this over ${nameOfOther(line)} could easily be luck, ${after}.`,
  };
}

function describeRegimes({ regimes }: EvidenceLine) {
  const order = ["rising", "falling", "flat"] as const;
  const parts = order.flatMap(kind => {
    const found = regimes.find(one => one.kind === kind);
    if (!found) return [];
    const stretches = `${found.count} ${kind} ${found.count === 1 ? "one" : "ones"}`;
    return [
      `${formatChange(found.strategy)} in ${stretches} (S&P 500 ${formatChange(found.market)})`,
    ];
  });
  if (!parts.length) return undefined;
  return `In 3-month stretches it averaged: ${parts.join("; ")}.`;
}

// Weak when the past speaks against it; holds up only when every check could be made and passed
function rate(line: EvidenceLine, checks: Check[]): Evidence["rating"] {
  if (line.days < MIN_DAYS_TO_JUDGE) return "cant-tell";
  const [market, equal, latest, nudges, luck] = checks;
  if ([market, equal, latest, nudges].some(check => check!.passed === "no"))
    return "weak";
  const isUnsure =
    line.plain || luck!.passed === "no" || Boolean(line.heldBack);
  return isUnsure ? "cant-tell" : "holds-up";
}

export function rateEvidence(line: EvidenceLine, made: Made): Evidence {
  const checks = [
    checkMarket(made),
    checkEqualParts(line, made),
    checkLatest(line),
    checkNudges(line),
    checkLuck(line),
  ];
  const isShort = line.days < MIN_DAYS_TO_JUDGE;
  return {
    rating: rate(line, checks),
    checks,
    periods: describeRegimes(line),
    caveat: isShort
      ? `Under 2 years is too little to tell either way. ${CAVEAT}`
      : CAVEAT,
  };
}

const VERDICT = {
  "holds-up": { tone: "good", label: "Holds up" },
  weak: { tone: "bad", label: "Weak" },
  "cant-tell": { tone: "warn", label: "Can't tell" },
} as const;

export const verdictOf = ({ rating }: Evidence) => VERDICT[rating];
