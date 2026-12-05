import { isBuyable } from "@/features/market/stock";
import {
  UniverseError,
  getUniverse,
  withUniverseChanges,
} from "@/features/strategies/design/universe";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import {
  findRepeatedKinds,
  explainRepeatedKinds,
  withRules,
} from "@/features/strategies/rules/rules-edit";
import type { Market } from "@/features/strategies/design/pipeline.types";
import type {
  StrategyRecord,
  UniverseChange,
} from "@/features/strategies/types/strategy-record";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// What a person can change about a strategy that has results: which stocks it is about, and its rules. Nothing is a change to the money: that
// is applied only once the revision has its own results and the person has seen what it would trade.
export type Change = { remove?: string[]; add?: string[]; rules?: RuleSpec[] };

// Why a change can't be made, in words that are safe to show the person
export class ReviseError extends Error {}

const NAME_MAX = 60;
const VERSION_SUFFIX = / v\d+$/;

// A strategy has results once its research is done; before that there is nothing to revise, only rules to edit
export const hasResults = ({
  status,
  stage,
}: Pick<StrategyRecord, "status" | "stage">) =>
  status !== "draft" || stage === "ready";

// The stock as the market spells it, whatever case it was written in
function findMarketSymbol(symbol: string, market: Market) {
  const found = market.stocks.find(
    stock => stock.symbol.toLowerCase() === symbol.trim().toLowerCase()
  );
  if (!found) throw new ReviseError(`${symbol} isn't a stock on Base`);
  return found;
}

const getMinLiquidity = (rules: RuleSpec[]) =>
  rules.find(rule => rule.type === RULE_TYPE.minLiquidity)?.amount ?? 0;

function checkAdditions(
  add: string[],
  rules: RuleSpec[],
  market: Market,
  already: string[]
) {
  return add.map(symbol => {
    const stock = findMarketSymbol(symbol, market);
    if (already.includes(stock.symbol))
      throw new ReviseError(`${stock.symbol} is already one of its stocks`);
    if (!isBuyable(stock))
      throw new ReviseError(
        `${stock.symbol} is listed on Base but has no pool to trade in yet`
      );
    // The strategy's own rule: picking a stock that breaks it would make a strategy that breaks its own rule on the first day
    const least = getMinLiquidity(rules);
    if ((stock.liquidity ?? 0) < least)
      throw new ReviseError(
        `${stock.symbol}'s pool is thinner than the strategy's own rule allows`
      );
    return stock.symbol;
  });
}

const listChanges = (remove: string[], add: string[]): UniverseChange[] => [
  ...remove.map(symbol => ({ kind: "remove" as const, symbol })),
  ...add.map(symbol => ({ kind: "add" as const, symbol })),
];

const describeChanges = (changes: UniverseChange[], rulesChanged: boolean) => {
  const describePart = (kind: UniverseChange["kind"], verb: string) => {
    const symbols = changes
      .filter(change => change.kind === kind)
      .map(({ symbol }) => symbol);
    return symbols.length ? `${verb} ${symbols.join(", ")}` : undefined;
  };
  const said = [
    describePart("remove", "removed"),
    describePart("add", "added"),
    rulesChanged ? "changed the rules" : undefined,
  ]
    .filter(Boolean)
    .join(", ");
  return [
    said
      ? `Revised from the strategy before it: ${said}.`
      : "The same strategy, tested again on today's prices.",
    said
      ? "These changes were made after seeing the results, so testing them on the same past can't show they help: the stocks that lost are the ones taken out."
      : undefined,
  ]
    .filter(Boolean)
    .join(" ");
};

const nameOf = (base: StrategyRecord, number: number) =>
  `${base.name.replace(VERSION_SUFFIX, "").slice(0, NAME_MAX - 5)} v${number}`;

// A new strategy from one that has results, with the changes made: a draft at the point where its rules are read and confirmed, so what follows
// is the ordinary way a strategy goes. The strategy it was made from is not touched. Nothing of its money comes across.
export function reviseOf(
  base: StrategyRecord,
  change: Change,
  market: Market,
  made: { idFor: (name: string) => string; at: string }
): StrategyRecord {
  if (!hasResults(base))
    throw new ReviseError(
      "Its research isn't done yet. Change its rules on the strategy itself"
    );

  const rules = change.rules ?? base.rules;
  if (change.rules) {
    const repeated = findRepeatedKinds(change.rules);
    if (repeated.length) throw new ReviseError(explainRepeatedKinds(repeated));
  }

  const before = getUniverse(base.strategy);
  const remove = [
    ...new Set(
      (change.remove ?? []).map(
        symbol => findMarketSymbol(symbol, market).symbol
      )
    ),
  ];
  const add = [
    ...new Set(checkAdditions(change.add ?? [], rules, market, before)),
  ];
  const both = remove.filter(symbol => add.includes(symbol));
  if (both.length)
    throw new ReviseError(`${both.join(", ")} can't be both removed and added`);

  let strategy = base.strategy;
  try {
    strategy = withUniverseChanges(base.strategy, { remove, add });
  } catch (error) {
    if (error instanceof UniverseError) throw new ReviseError(error.message);
    throw error;
  }

  const number = (base.basedOn?.number ?? 1) + 1;
  const changes = listChanges(remove, add);
  const rulesChanged =
    Boolean(change.rules) &&
    JSON.stringify(change.rules) !== JSON.stringify(base.rules);
  const name = nameOf(base, number);
  const stocks = getUniverse(strategy);
  // Only a change is made with hindsight: the same strategy tested again on today's prices is not
  const isChanged = changes.length > 0 || rulesChanged;

  // The rules, with what follows from them (the budget, the loss row), then the words and the list of stocks the revision says
  const withNewRules = change.rules ? withRules(base, rules) : base;
  const summary = withNewRules.summary.map(row =>
    row.label === "Include" ? { ...row, value: stocks.join(", ") } : row
  );

  return {
    id: made.idFor(name),
    ownerId: base.ownerId,
    name,
    brief: base.brief,
    status: "draft",
    stage: "rules",
    rules,
    strategy: { ...strategy, name },
    summary,
    assumption: describeChanges(changes, rulesChanged),
    budget: withNewRules.budget,
    basedOn: {
      id: base.id,
      name: base.name,
      number,
      changes,
      afterResults: isChanged,
    },
    holdings: [],
    cash: 0,
    events: [{ kind: "created", at: made.at }],
    createdAt: made.at,
    updatedAt: made.at,
  };
}
