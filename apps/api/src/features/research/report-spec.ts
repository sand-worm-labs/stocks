import type { RuleSpec } from "@/features/strategies/rules/spec";
import { REPORT_SECTIONS, getSectionTitle } from "./report-outline";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import {
  describePeriod,
  STANDARD_PERIOD_DAYS,
  type TestSettings,
} from "./test-settings";

// What a person cares about, read from how they put it. It decides which four numbers lead their report, so a person who said they'd panic
// at a loss sees the worst fall first, and one who wants to beat the market sees how far ahead it is.
export type Priority = "growth" | "protect" | "steady" | "beat" | "spread";

const SIGNALS: Record<Priority, RegExp> = {
  growth: /\b(grow|growth|return|gain|profit|double|20%|make money)\b/i,
  protect:
    /\b(panic|safe|safely|protect|lose|loss|drop|fall|drawdown|worried|nervous|can'?t afford)\b/i,
  steady:
    /\b(steady|stable|smooth|low risk|calm|sleep|consistent|beginner|first time|new to)\b/i,
  beat: /\b(beat|outperform|better than|vs\.? the (market|s&p)|alpha)\b/i,
  spread:
    /\b(diversif|spread|no more than|max(imum)? \d+%|cap|any one|single stock|concentrat)\b/i,
};

export function findPriorities(brief: string, rules: RuleSpec[]): Priority[] {
  const found = (Object.keys(SIGNALS) as Priority[]).filter(priority =>
    SIGNALS[priority].test(brief)
  );
  // A stop on the portfolio, or a cap on one stock, is a priority even when the words for it weren't used
  if (
    rules.some(({ type }) => type === RULE_TYPE.portfolioStop) &&
    !found.includes("protect")
  )
    found.push("protect");
  if (
    rules.some(({ type }) => type === RULE_TYPE.maxWeight) &&
    !found.includes("spread")
  )
    found.push("spread");
  return found;
}

export type KpiId =
  | "cagr"
  | "maxDrawdown"
  | "edge"
  | "sharpe"
  | "beta"
  | "badYear"
  | "positiveMonths"
  | "volatility"
  | "recent";

// How much each number matters to each priority. Everyone is shown the return and the worst fall unless they said something else matters
// more, because those are what someone buying a stock most needs to see.
const WEIGHTS: Record<
  KpiId,
  { base: number } & Partial<Record<Priority, number>>
> = {
  cagr: { base: 5, growth: 3, beat: 1 },
  maxDrawdown: { base: 4.5, protect: 5, steady: 1 },
  edge: { base: 2, beat: 6, growth: 1 },
  sharpe: { base: 2.5, steady: 2, beat: 1 },
  beta: { base: 1.5, protect: 1, spread: 0.5, beat: 1 },
  badYear: { base: 1, protect: 3, steady: 2 },
  positiveMonths: { base: 0.5, steady: 4 },
  volatility: { base: 0.5, steady: 3, protect: 0.5 },
  recent: { base: 1, growth: 0.5 },
};

const ORDER = Object.keys(WEIGHTS) as KpiId[];

// Every number, most worth showing this person first. The same brief always gives the same order.
export function rankKpis(priorities: Priority[]): KpiId[] {
  const score = (id: KpiId) =>
    WEIGHTS[id].base +
    priorities.reduce((sum, priority) => sum + (WEIGHTS[id][priority] ?? 0), 0);
  return ORDER.toSorted(
    (first, second) =>
      score(second) - score(first) ||
      ORDER.indexOf(first) - ORDER.indexOf(second)
  );
}

// The four that lead the report
export const pickKpis = (priorities: Priority[]) =>
  rankKpis(priorities).slice(0, 4);

const READS: Record<Priority, string> = {
  growth: "how much it grew",
  protect: "how far it fell, since they said a loss would worry them",
  steady: "how smooth the ride was",
  beat: "whether it beat just holding the market",
  spread: "whether the money was spread out",
};

// The parts of the report as an agent is told them, numbered as the report numbers them
const describeOutline = () =>
  REPORT_SECTIONS.map(
    ({ id, reads }) => `- ${getSectionTitle(id)} (id: ${id}): ${reads}`
  ).join("\n");

// The instructions a researcher is given with the person's own words, so the report comes back in the shape the app shows. They are
// written for an agent (Sandworm's, or one driving it) and are what makes its notebooks print what the report needs. The researcher does
// the sums; it doesn't decide what the report says.
// The settings beyond the period that the person chose, each as an order to whoever runs the test
function describeChosen({ rebalanceDays, slippage, holdBack }: TestSettings) {
  const rebalance = [
    ...(holdBack
      ? [
          "Leave the latest 30% of the period out of the test altogether: don't fetch or look at it.",
        ]
      : []),
    ...(rebalanceDays
      ? [`Rebalance every ${rebalanceDays} trading days.`]
      : []),
  ];
  if (slippage === undefined) return rebalance;
  const allowance = Number((slippage * 100).toFixed(2));
  return [
    ...rebalance,
    `Allow ${allowance}% for slippage on every trade, on top of the swap fee.`,
  ];
}

export function reportInstructions(
  priorities: Priority[],
  kpis: KpiId[],
  settings: TestSettings = {}
) {
  const { periodDays, endDate } = settings;
  const period = describePeriod(periodDays ?? STANDARD_PERIOD_DAYS);
  const until = endDate ? ` up to ${endDate}` : "";
  const cares = priorities.length
    ? priorities.map(priority => READS[priority]).join("; ")
    : "how it did against the market";
  return [
    `Report structure. Test the plan on the last ${period} of real daily prices${until} against the S&P 500 (SPY), after trading costs and with the rules' stop.`,
    ...describeChosen(settings),
    "Test with only what the rules say. When they set no loss limit, say none was set and never assume one.",
    `The person cares about: ${cares}. Lead with these four numbers: ${kpis.join(", ")}.`,
    "One notebook for the test, and only one: get it with `open_strategy_notebook` (kind backtest), which puts it in the strategy's folder, and never make one yourself. The notebook is the report with its working shown, so lay it out as the report is.",
    `Start with a cell titled "Start here": the person's idea, their rules, what is tested and what couldn't be (see \`coverage\`). Then the parts below, in this order. Each part is a markdown cell whose title is exactly the one given and whose text says what it shows, followed by the cells for it. Say in words, in a printed line, what each cell found.\n${describeOutline()}`,
    "Have the notebook print lines of `STOCKS_RESULT {json}` for what it found, each under 3,000 characters, next to the words a person reads. The report is made from those lines.",
    'Give the strategy a name. Read the person\'s idea and choose a short, specific name that says what the strategy is, in plain words, such as "Steady dividend payers" or "Four growth stocks aiming for 20%": under 60 characters, no quotes, no "strategy" or "portfolio" in it. Pass it as `name` when you submit. A name the person already chose is never replaced.',
    "Tell the person what you are doing as you work, with `log_research`: each cell you write or run, and a line on what you found. They follow it from the strategy's own chat, as they can in Sandworm.",
    "When you submit the research, pass `blocks`: for each part, the id of its heading cell, so the report can link to it. Leave a part out if you don't have its block id.",
    "Say plainly when a stock has no price history. Never promise a return; give what history shows and how wide the spread was.",
    "Check the result against the same stocks held in equal parts, over the latest part of the period on its own, and with settings nudged, and say in your checks what didn't survive. Only a test the app runs is rated holds up, weak or can't tell, so don't use those words as your verdict.",
  ].join("\n");
}
