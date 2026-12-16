// Sent on the window when research has just started, so the watcher begins looking at once instead of at its next turn
export const RESEARCH_EVENT = "sandworm:research";

// What can be asked for in one tap while the research runs
export const RESEARCH_ACTIONS = [
  {
    label: "Search the web",
    message:
      "Search the web for what bears on this strategy, and put each finding in a cell of the research notebook with its link.",
  },
] as const;

// For someone who wants to learn before they confirm: research first, then the rules. The wording is read for settings as any message is,
// so it names no amount, stock, goal or limit.
export const RULES_ACTIONS = [
  {
    label: "Research first",
    message:
      "Before I confirm the rules, search the web about my idea and put each finding in a cell of the research notebook with its link. Then tell me what it means for the rules, and leave them as they are for now.",
  },
] as const;

// Offered only once the standard backtest has results: there is one backtest, and this goes further than it
export const REPORT_ACTIONS = [
  {
    label: "Test further in Python",
    message:
      "Take this strategy's backtest further in Python than the standard report, and add it to the research notebook.",
  },
] as const;

// The backtest's standard period, when nobody chose one (apps/api research/test-settings.ts)
export const STANDARD_PERIOD_DAYS = 1095;

// Said in the strategy's chat while the backtest runs
export const testingOn = (period: string) =>
  `I'm testing this on ${period} of real prices. The work is done in one notebook in your Sandworm account, linked here when it is made, so you can open it and read every number.`;

/// A period in the words it is said in: "3 years", "90 days"
export function describePeriod(days: number) {
  const years = days / 365;
  if (!Number.isInteger(years)) return `${days} days`;
  return years === 1 ? "1 year" : `${years} years`;
}
