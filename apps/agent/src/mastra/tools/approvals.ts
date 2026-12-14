import {
  CARD_VALUE_CHARS,
  MAX_CARD_ROWS,
  MESSAGES,
  SECRET_SETTING_TOOL,
  STOCKS_ASKS_FIRST,
  TOOL_PREFIX,
} from "../../constants";
import { logger } from "../../lib/log";
import { isSandwormRisk, shouldWaitForConfirm } from "../mcp/stocks-mcp";

const log = logger("approvals");

// One step the model asked for that moves money or removes something. It is
// not done: the person is shown it as a card and confirms it, and only then is
// the tool run, by /tool, as the person.
export type Proposal = {
  tool: string;
  args: Record<string, unknown>;
  title: string;
  rows: { label: string; value: string }[];
};

type Gated = { execute?: (input: never, context: never) => Promise<unknown> };

const nameOf = (toolKey: string) => toolKey.slice(TOOL_PREFIX.length);

const humanize = (words: string) => {
  const spaced = words.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
};

const formatArgValue = (value: unknown) => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > CARD_VALUE_CHARS
    ? `${text.slice(0, CARD_VALUE_CHARS)}…`
    : text;
};

// Secrets are named on a card, never shown
const listVariableNames = (variables: unknown) =>
  Array.isArray(variables)
    ? variables.map(each => (each as { name?: unknown }).name).join(", ")
    : "";

const hideSecretValues = (tool: string, args: Record<string, unknown>) =>
  tool === SECRET_SETTING_TOOL
    ? { ...args, variables: listVariableNames(args.variables) }
    : args;

// The tools that start a backtest
const BACKTEST_TOOLS = new Set(["confirm_rules", "rerun_backtest"]);

// What a backtest will run with, in words. The period is on the card even when none was asked for, so the person sees it before they say yes;
// the other settings are there when they were asked for.
function testRows(args: Record<string, unknown>) {
  const { periodDays, endDate, rebalanceDays, slippage, holdBack } = args;
  const length =
    typeof periodDays === "number" ? `${periodDays} days` : "3 years";
  const rows = [
    {
      label: "Period tested",
      value: endDate
        ? `${length} up to ${String(endDate)}`
        : `The last ${length}`,
    },
  ];
  if (typeof rebalanceDays === "number")
    rows.push({
      label: "Rebalanced",
      value: `Every ${rebalanceDays} trading days`,
    });
  if (typeof slippage === "number")
    rows.push({
      label: "Slippage allowed",
      value: `${Number((slippage * 100).toFixed(2))}%`,
    });
  if (holdBack === true)
    rows.push({ label: "Kept unseen", value: "The latest part of the period" });
  return rows;
}

/// What the person is asked to confirm, spelled out from the call itself and
/// never from what the model says about it, so the card can't differ from what
/// would be done
export function summarize(tool: string, args: Record<string, unknown>) {
  const { periodDays, endDate, rebalanceDays, slippage, holdBack, ...others } =
    hideSecretValues(tool, args);
  const settings = { periodDays, endDate, rebalanceDays, slippage, holdBack };
  const isBacktest = BACKTEST_TOOLS.has(tool);
  const tested = isBacktest ? testRows(settings) : [];
  // Only a backtest says these in its own words; any other tool's arguments are listed as they are
  const rest = isBacktest ? others : { ...settings, ...others };
  const given = Object.entries(rest)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([label, value]) => ({
      label: humanize(label),
      value: formatArgValue(value),
    }));
  const effect = STOCKS_ASKS_FIRST.get(tool);
  const said = effect ? [{ label: "What happens", value: effect }] : [];
  const rows = [...said, ...tested, ...given].slice(0, MAX_CARD_ROWS);
  return { title: humanize(tool), rows };
}

const isSameCall = (first: Proposal, second: Proposal) =>
  first.tool === second.tool &&
  JSON.stringify(first.args) === JSON.stringify(second.args);

/// The tools as the model gets them: every one, but a tool that moves money or
/// removes something only records what it was asked to do. `proposals` fills
/// as the model works. A call that names no strategy is for the one the chat
/// is about.
export function gateDestructive<Tool extends object>(
  tools: Record<string, Tool>,
  strategyId: string,
  proposals: Proposal[]
) {
  const entries = Object.entries(tools).map(([key, tool]) => {
    if (!shouldWaitForConfirm(key, tool)) return [key, tool] as const;

    const propose = async (input: Record<string, unknown>) => {
      // `request` is the model's retelling of what the person said, which is no part of the step
      const asked = { ...input };
      delete asked.request;
      // Only a Stocks tool is about a strategy
      const args = isSandwormRisk(key) ? input : { strategyId, ...asked };
      const proposal: Proposal = {
        tool: nameOf(key),
        args,
        ...summarize(nameOf(key), args),
      };
      const isRepeat = proposals.some(each => isSameCall(each, proposal));
      if (!isRepeat) proposals.push(proposal);
      log.info("A step is waiting for the person", {
        tool: proposal.tool,
        isRepeat,
      });
      return MESSAGES.waiting;
    };

    // The same tool, with only what it does changed
    const gated: Gated = Object.assign(
      Object.create(Object.getPrototypeOf(tool) as object | null) as object,
      tool,
      { execute: propose }
    );
    return [key, gated as Tool] as const;
  });
  return Object.fromEntries(entries);
}
