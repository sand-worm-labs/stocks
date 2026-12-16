import { isDeepStrictEqual } from "node:util";

import { LEDGER_KIND, TRADE_SIDE } from "@/features/money/trade.constants";
import { listSymbols } from "@/features/strategies/language/evaluate";
import {
  MIN_BUY_AMOUNT,
  SWAP_FEE_RATE,
} from "@/features/strategies/trading/trade.constants";
import { generateName } from "@/features/strategies/design/local-pipeline";
import { analyzeBrief } from "@/features/strategies/brief/analyze";
import { withIdeaPeriod } from "@/features/strategies/brief/backtest-period";
import { findNamedItems } from "@/features/strategies/brief/idea-coverage";
import { findMentionedStocks } from "@/features/strategies/brief/mentioned";
import type { Answers } from "@/features/strategies/brief/follow-up";
import {
  type FocusChange,
  withFocus,
  withPurpose,
  withStocks,
} from "@/features/strategies/design/assemble";
import { explainNoChange } from "@/features/strategies/design/left-out";
import { splitDeposit } from "@/features/money/deposit";
import { ResearchFailure } from "@/features/research/research-failure";
import {
  type ResearchResult,
  researchResultSchema,
} from "@/features/research/research-result";
import { isSandwormLink } from "@/features/research/sandworm-link";
import { describeAsked } from "@/features/research/tested-with";
import type { TestSettings } from "@/features/research/test-settings";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import { findRulesProblem } from "@/features/strategies/rules/rule-problems";
import { StoreConflict } from "./store-conflict";
import { StrategyConflict, StrategyError } from "./strategy-error";
import { withFee } from "@/features/money/fee";
import {
  buildDepositLines,
  LedgerError,
  getLedger,
  positionsOf,
  buildSaleLines,
  withdrawLine,
  withLines,
} from "@/features/money/ledger";
import type { AgentStep } from "@/features/research/types/agent-step.types";
import type {
  Design,
  Market,
  Pipeline,
} from "@/features/strategies/design/pipeline.types";
import { createBlankDesign } from "@/features/strategies/design/blank-design";
import { buildBuyOrders } from "@/features/strategies/design/buy-orders";
import {
  readBuyShares,
  readTargetShares,
  NO_PAST,
  type MarketPast,
} from "@/features/playbook/read-shares";
import { hasMethod } from "@/features/playbook/shares";
import {
  buildPlainBuyDesign,
  readPlainBuy,
} from "@/features/strategies/design/plain-buy";
import type { Holding } from "@/features/strategies/types/holding.types";
import type {
  Funding,
  LedgerLine,
  StrategyEvent,
  ResearchRun,
  StrategyRecord,
  StrategyStore,
} from "@/features/strategies/types/strategy-record";
import { toPortfolio } from "./to-portfolio";
import { compareRevision } from "./compare-revision";
import { type Change, ReviseError, reviseOf } from "./revise";
import { nextVersionOf } from "./versions";
import {
  signApproval,
  checkApproval,
} from "@/features/strategies/trading/preview-approval";
import {
  planRebalance,
  rebalanceLines,
} from "@/features/strategies/trading/rebalance";
import { findOffScheduleReason } from "@/features/strategies/rules/off-schedule";
import type { Notebook } from "@/features/strategies/notebooks/notebook-at";
import type { NotebookMaker } from "@/features/strategies/notebooks/strategy-notebooks.service";
import {
  explainFixedRules,
  findRepeatedKinds,
  explainRepeatedKinds,
  STILL_DESIGNING_REASON,
  type RulesSetBy,
  withRules,
  explainNoSuchRule,
  withoutRule,
  withRule,
  type RuleMatch,
} from "@/features/strategies/rules/rules-edit";
import { settings } from "@/config/settings";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

export const NAME_MAX_LENGTH = 60;
export const RESEARCH_MS = 45_000;
export const BRIEF_MAX_LENGTH = 2000;

export { StrategyConflict, StrategyError } from "./strategy-error";

const MOST_ATTEMPTS = 3;

// A run that Sandworm does from here that has gone this long with no result is not coming: it is stopped, so the person can try again
// instead of watching a card that never changes
export const RESEARCH_DEADLINE_MS = 30 * 60 * 1000;

// How long a deleted strategy stays in the trash, where it can be put back, before it is deleted for good
export const TRASH_DAYS = 30;
export const INTERRUPTED =
  "The research was interrupted when the server restarted. Try again.";
const TOO_LONG =
  "The research is taking much longer than it should. Try again.";

const countDoneSteps = (steps?: AgentStep[]) =>
  steps?.filter(({ state }) => state === "done").length ?? 0;

// Does `work` again, from a fresh read, when it was refused because the strategy changed under it. For steps that belong to the system and
// not to a person's click (research finishing), which have nobody to tell to try again, and for a change to one rule, which means the same
// on the newer list.
async function retryFromFreshRead<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof StrategyConflict) || attempt === MOST_ATTEMPTS)
        throw error;
    }
  }
}

const cleanName = (name: string) =>
  name.trim().replace(/\s+/g, " ").slice(0, NAME_MAX_LENGTH);
const ID_WORDS = 5;
const takeFirstWords = (text: string) =>
  text.split(/\s+/).slice(0, ID_WORDS).join(" ");

const toSlug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "strategy";

export function fill(record: Pick<StrategyRecord, "orders">, amount: number) {
  const orders = record.orders ?? [];
  const plan = orders.reduce((sum, { spend }) => sum + spend, 0);
  const scale = plan ? amount / plan : 0;
  const holdings: Holding[] = orders.map(({ symbol, spend, receive }) => ({
    symbol,
    units: receive * scale,
    entryPrice: receive ? spend / receive : 0,
    cost: spend * scale,
    value: spend * scale,
  }));
  return {
    plan,
    holdings,
    fee: amount * SWAP_FEE_RATE,
    total: withFee(amount),
  };
}

// What a real research run is given about the person who started it. The token is theirs on Sandworm, so the work is done as them and in
// their workspace; it is never stored.
export type ProduceContext = {
  sandwormToken?: string;
  // An agent from outside is doing the research itself and will hand it back, so there is no Sandworm login of the person's to need
  submittedByAgent?: boolean;
  // Makes the run's notebook in the strategy's folder. Without it, whoever does the work makes one on its own.
  newNotebook?: (
    sandworm: NotebookMaker,
    strategy: StrategyRecord
  ) => Promise<Notebook>;
  // How many variants of this strategy have been tested, this one among them: the more tried, the more a lead has to show
  tried?: number;
  // Told by the producer as it goes, so the person can watch the run and open each notebook when it exists
  progress?: (steps: AgentStep[]) => Promise<void>;
};

// Whoever does the research. With a producer the run is "waiting": it ends when a result comes in. A producer that can `run` does the work
// from here (a notebook run on Sandworm, started after the request is answered); one that can't is waited on, and an agent from outside reports with
// `completeResearch`. Without a producer the stand-in's timed run is used.
export type Producer = {
  // Who does the work, so the person is told the truth about what they are waiting for. A run on Sandworm is made from here, in this process.
  runner?: "sandworm" | "agent";
  // True when the work is done as the person on Sandworm, so it can't start without their login there
  needsSandworm?: boolean;
  run?: (
    record: StrategyRecord,
    context: ProduceContext
  ) => Promise<ResearchResult>;
};

type Dependencies = {
  store: StrategyStore;
  pipeline: Pipeline;
  producer?: Producer;
  // Today's price of each stock, by symbol. Money is moved at these, not at what the browser shows.
  prices?: () => Promise<Record<string, number>>;
  // Each stock's past closes and company accounts, for the rules that split or rank by them
  past?: MarketPast;
  // Read when the agent needs to see the market, so the service doesn't fetch it for steps that don't
  market: () => Promise<Market>;
  // Makes a notebook readable by anyone with its link, and gives that link. It never throws: research doesn't fail for want of one.
  publish?: (
    ownerId: string,
    notebookUrl: string
  ) => Promise<string | undefined>;
  now?: () => Date;
  random?: () => string;
};

// Making a strategy, from the idea to trading: each step checks that the strategy is the person's own and that it is at the point the
// step belongs to, so a step can't be skipped or done twice, however the API is called. The agent and the store are given, which is how
// this is tested, and how the real agent and a real database replace the stand-ins without it changing.
export function createStrategyService({
  store,
  pipeline,
  producer,
  prices = async () => ({}),
  past = NO_PAST,
  market,
  publish = async () => undefined,
  now = () => new Date(),
  random = () => Math.random().toString(36).slice(2, 6),
}: Dependencies) {
  // What buying a strategy would buy: each stock's share by its rules. Refused when they need past prices that can't be had, rather than
  // buying something other than what they say.
  async function buildOrders(design: Design, stocks: Market) {
    const symbols = listSymbols(design.strategy.root).filter(symbol =>
      stocks.stocks.some(stock => stock.symbol === symbol && stock.price)
    );
    const shares = await readBuyShares(symbols, design.rules, past);
    if (!shares)
      throw new StrategyError(
        "The past prices or company accounts your rules read can't be reached. Try again in a moment",
        503
      );
    return buildBuyOrders(design, stocks, shares);
  }

  // A strategy that isn't theirs is not found, the same as one that doesn't exist
  async function getOwned(ownerId: string, id: string) {
    const record = await store.get(id);
    // What is in the trash is not a strategy any step can work on: it is put back first
    if (!record || record.ownerId !== ownerId || record.deletedAt)
      throw new StrategyError("That strategy wasn't found", 404);
    return record;
  }

  // A strategy of theirs that is in the trash, for the steps that are about the trash
  async function getRemoved(ownerId: string, id: string) {
    const record = await store.get(id);
    if (!record || record.ownerId !== ownerId || !record.deletedAt)
      throw new StrategyError("That isn't in the trash", 404);
    return record;
  }

  // Keeps the record, at the revision the store gives it. Refused, as a StrategyConflict, if the strategy was saved since the revision this record was read at.
  const save = async (record: StrategyRecord) => {
    const next = { ...record, updatedAt: now().toISOString() };
    try {
      return { ...next, revision: await store.save(next) };
    } catch (error) {
      if (error instanceof StoreConflict) throw new StrategyConflict();
      throw error;
    }
  };

  const appendEvent = (record: StrategyRecord, kind: StrategyEvent["kind"]) => [
    ...(record.events ?? []),
    { kind, at: now().toISOString() },
  ];

  // A run that Sandworm does from here, which is still going: it has no result and has not failed
  const isSandwormRun = (record: StrategyRecord) =>
    isResearching(record) &&
    record.research?.mode === "waiting" &&
    (record.research.runner ?? "sandworm") === "sandworm" &&
    !record.research.result &&
    !record.research.error;

  const isOverdue = (record: StrategyRecord) =>
    isSandwormRun(record) &&
    now().getTime() - Date.parse(record.research?.startedAt ?? "") >
      RESEARCH_DEADLINE_MS;

  // Ends a run with what went wrong, from a fresh read, unless it has finished or failed in the meantime
  const stopRun = (ownerId: string, id: string, error: string) =>
    retryFromFreshRead(async () => {
      const fresh = await getOwned(ownerId, id);
      if (!isSandwormRun(fresh) || !fresh.research) return fresh;
      return save({ ...fresh, research: { ...fresh.research, error } });
    });

  // Research that has run its time is done: the strategy is ready, and that is noted for its activity and notifications. This is the one
  // place a run ends. The stand-in's ends when its time is up, found out whenever the strategy is next looked at; Sandworm's will end it
  // when it reports back, by calling this.
  const finish = (record: StrategyRecord) =>
    save({ ...record, stage: "ready", events: appendEvent(record, "ready") });

  const isResearching = (record: StrategyRecord) =>
    record.status === "draft" && record.stage === "researching";

  const isBeingLookedOver = (record: StrategyRecord) =>
    record.status === "draft" && record.stage === "rules";

  // A backtest that has finished can be run again with other settings, until the strategy trades
  const canRunAgain = (record: StrategyRecord) =>
    record.status === "draft" &&
    record.stage === "ready" &&
    Boolean(record.research);

  // Rules that name the buying days leave no rebalancing to choose, and a setting that would do nothing is never taken
  function checkSettings(record: StrategyRecord, settings?: TestSettings) {
    const hasSchedule = record.rules.some(
      rule => rule.type === RULE_TYPE.schedule
    );
    if (hasSchedule && settings?.rebalanceDays)
      throw new StrategyError(
        "Its rules say when to buy, so there is no rebalancing to set",
        400
      );
  }

  // A run as it begins: waited for when someone really does it, timed by the stand-in when nothing is connected
  function beginRun(settings?: TestSettings): ResearchRun {
    const startedAt = now();
    const run = { startedAt: startedAt.toISOString(), settings };
    if (producer)
      return { ...run, mode: "waiting", runner: producer.runner ?? "sandworm" };
    const readyAt = new Date(startedAt.getTime() + RESEARCH_MS).toISOString();
    return { ...run, mode: "timed", readyAt };
  }

  // A run that hasn't finished gives way to the earlier one of the same rules, so those rules keep their result
  const dropUnfinishedRun = async (record: StrategyRecord) => {
    if (!isResearching(record) || !record.research) return false;
    return store.dropUnfinishedRun(record.id, record.research.startedAt);
  };

  // Still being looked over, or made ready to buy without being researched
  const isUnresearched = (record: StrategyRecord) =>
    isBeingLookedOver(record) ||
    (record.status === "draft" && record.stage === "ready" && !record.research);

  // Rules can be changed until the strategy trades, so only one that has, or whose design isn't written yet, is refused
  const canChangeRules = (record: StrategyRecord) =>
    record.status === "draft" && record.stage !== "designing";

  // Research is about the rules it was run on, so changed rules go back to be confirmed and researched again. What was found is
  // never thrown away: a strategy with a backtest or a report moves on to its next version, and the one before keeps all of it.
  const withoutResearch = (record: StrategyRecord): StrategyRecord => ({
    ...record,
    version: nextVersionOf(record),
    stage: "rules",
    research: undefined,
    report: undefined,
    orders: undefined,
  });

  async function replaceRules(
    record: StrategyRecord,
    rules: RuleSpec[],
    setBy?: RulesSetBy
  ) {
    if (record.stage === "designing")
      throw new StrategyError(STILL_DESIGNING_REASON, 409);
    if (record.status !== "draft")
      throw new StrategyError(explainFixedRules(record.status), 409);
    const repeated = findRepeatedKinds(rules);
    if (repeated.length)
      throw new StrategyError(explainRepeatedKinds(repeated), 400);
    const today = now().toISOString().slice(0, 10);
    const problem = findRulesProblem(rules, record, today);
    if (problem) throw new StrategyError(problem, 422);
    const changed = withRules(record, rules, setBy);
    if (isBeingLookedOver(record)) return save(changed);
    // Saving the same rules again must not cost the person their research
    if (isDeepStrictEqual(rules, record.rules)) return record;
    await dropUnfinishedRun(record);
    return save(withoutResearch(changed));
  }

  // A strategy waiting for the research that is being handed back, or a refusal
  async function getWaiting(
    ownerId: string,
    id: string,
    runStartedAt?: string
  ) {
    const record = await getOwned(ownerId, id);
    const isOtherRun =
      runStartedAt !== undefined && record.research?.startedAt !== runStartedAt;
    if (
      !isResearching(record) ||
      record.research?.mode !== "waiting" ||
      isOtherRun
    )
      throw new StrategyError("It isn't waiting for research", 409);
    return { ...record, research: record.research };
  }

  // What a run that stopped had already written can be read too
  async function publishWritten(ownerId: string, id: string) {
    const { research } = await getOwned(ownerId, id);
    const urls = research?.progress?.flatMap(({ url }) => (url ? [url] : []));
    for (const url of new Set(urls)) await publish(ownerId, url);
  }

  // The one place a real run ends well. A result is checked in full here, whoever it comes from, and only taken while the strategy is
  // being researched, so it can't replace the findings of one that is ready or trading.
  async function completeResearch(
    ownerId: string,
    id: string,
    result: unknown,
    // Set by a run started from here, so one begun on rules that have since changed can't report onto the new ones
    runStartedAt?: string
  ) {
    const parsed = researchResultSchema.safeParse(result);
    if (!parsed.success)
      throw new StrategyError(
        "The research result is missing something or has something wrong in it",
        422
      );
    if (!isSandwormLink(parsed.data.notebook.url))
      throw new StrategyError("The notebook link has to lead to Sandworm", 422);
    // A backtest is run in one notebook: a step that points at another is a second one, which makes the report hard to follow
    const { notebook, steps } = parsed.data;
    if (steps.some(({ url }) => url && url !== notebook.url))
      throw new StrategyError(
        "A strategy is researched in one notebook. Every step has to link to the same notebook as `notebook`, so put it all in that one",
        422
      );

    // Refused before anything is published: a result nobody is waiting for makes no notebook readable
    await getWaiting(ownerId, id, runStartedAt);
    const publicUrl = await publish(ownerId, notebook.url);

    // Progress is being written as the run goes, so a read can be out of date by the time this saves; it is read again and saved again
    return retryFromFreshRead(async () => {
      const record = await getWaiting(ownerId, id, runStartedAt);
      // Whoever did the research may have found a better name for it than the one made from the idea alone. A name the person chose stays.
      const suggested = parsed.data.name ? cleanName(parsed.data.name) : "";
      const isStillMade = record.name === generateName(record.brief);
      const name = suggested && isStillMade ? suggested : record.name;
      const { name: _suggested, ...result } = parsed.data;
      // A run made here says what it tested. One handed in from outside is only known by what was asked of it, never by what it claims.
      const testedWith = runStartedAt
        ? result.testedWith
        : describeAsked(record.rules, record.research?.settings);
      // The same for the evidence: a rating is only ever one this server worked out from its own run
      const evidence = runStartedAt ? result.evidence : undefined;
      const scorecard = runStartedAt ? result.scorecard : undefined;
      return finish({
        ...record,
        name,
        strategy: { ...record.strategy, name },
        research: {
          ...record.research,
          result: {
            ...result,
            testedWith,
            evidence,
            scorecard,
            notebook: { ...result.notebook, publicUrl },
          },
          error: undefined,
        },
      });
    });
  }

  // A live strategy that trades on testnet, whose money this app can move. One that trades from a wallet has trades signed on the chain,
  // which come later, so nothing is recorded for it here.
  async function getTestnetStrategy(ownerId: string, id: string) {
    const record = await getOwned(ownerId, id);
    if (record.status === "closed")
      throw new StrategyError("This strategy is closed", 409);
    if (record.status !== "live")
      throw new StrategyError("It isn't trading yet", 409);
    if (record.funding?.mode !== "testnet")
      throw new StrategyError(
        "This strategy trades from your wallet: use + Invest, Sell or Close on its page, where your wallet signs it",
        409
      );
    return record;
  }

  // Applies a change to the ledger, turning what's wrong with it into something to tell the person
  async function moveMoney(
    record: StrategyRecord,
    lines: (
      priceOf: (symbol: string) => number | undefined
    ) => ReturnType<typeof buildSaleLines>
  ) {
    const quotes = await prices();
    const held = new Map(
      record.holdings.map(({ symbol, entryPrice }) => [symbol, entryPrice])
    );
    // Today's price, or what was paid when there is no price to be had, so a stock that has dropped out of the feed can still be sold
    const priceOf = (symbol: string) => quotes[symbol] ?? held.get(symbol);
    try {
      const next = withLines(record, lines(priceOf));
      return {
        saved: await save(next),
        lines: next.ledger!.slice(getLedger(record).length),
      };
    } catch (error) {
      if (error instanceof LedgerError)
        throw new StrategyError(error.message, 400);
      throw error;
    }
  }

  // Research that has run its time is finished as it is read
  const settle = async (record: StrategyRecord) => {
    const due =
      record.research?.readyAt &&
      Date.parse(record.research.readyAt) <= now().getTime();
    if (!isResearching(record) || !record.report || !due) return record;

    // Looking at a strategy must never fail because it changed while it was looked at: if another step got there first, what it did stands
    try {
      return await finish(record);
    } catch (error) {
      if (error instanceof StrategyConflict)
        return (await store.get(record.id)) ?? record;
      throw error;
    }
  };

  const capOf = ({ rules }: StrategyRecord) =>
    rules.find(rule => rule.type === RULE_TYPE.maxWeight)?.limit ?? 1;

  // Today's price of what is held, and nothing for a stock with no price today: a rebalance isn't made at what was paid
  async function quoteOf() {
    const quotes = await prices();
    return (symbol: string) => quotes[symbol];
  }

  // What starting `target` with the money of `base` would do: everything base holds sold at today's prices, and what comes of it spent on the
  // plan's stocks, as far as the plan can take. Worked out for the preview and again when it is applied, so the two are the same sum.
  async function switchPlan(base: StrategyRecord, target: StrategyRecord) {
    const price = await quoteOf();
    const { holdings, cash } = positionsOf(getLedger(base));
    const unpriced = holdings
      .filter(({ symbol }) => !price(symbol))
      .map(({ symbol }) => symbol);
    const sells = holdings.flatMap(({ symbol, units }) => {
      const at = price(symbol);
      if (!at) return [];
      const value = units * at;
      return [{ symbol, units, price: at, value, fee: value * SWAP_FEE_RATE }];
    });
    const received =
      cash + sells.reduce((sum, { value, fee }) => sum + value - fee, 0);
    const {
      plan,
      holdings: bought,
      total,
    } = fill(
      target,
      Math.min(
        received / (1 + SWAP_FEE_RATE),
        (target.orders ?? []).reduce((sum, { spend }) => sum + spend, 0)
      )
    );
    const spend = total / (1 + SWAP_FEE_RATE);
    return {
      unpriced,
      sells,
      received,
      spend,
      plan,
      buys: bought.map(({ symbol, units, cost }) => ({
        symbol,
        units,
        spend: cost,
      })),
      fees:
        sells.reduce((sum, { fee }) => sum + fee, 0) + spend * SWAP_FEE_RATE,
      // What can't be placed, because the plan takes no more, stays with the person
      leftOver: received - total,
    };
  }

  // A strategy that can be switched to: a revision, with its research done, of a strategy that is trading on testnet
  async function getSwitchable(ownerId: string, id: string) {
    const target = await getOwned(ownerId, id);
    if (!target.basedOn)
      throw new StrategyError("It isn't a revision of another strategy", 409);
    if (target.status !== "draft" || target.stage !== "ready")
      throw new StrategyError(
        "It isn't ready to trade: its research has to be done first",
        409
      );
    const base = await getTestnetStrategy(ownerId, target.basedOn.id).catch(
      (error: unknown) => {
        if (error instanceof StrategyError && error.status === 404)
          throw new StrategyError(
            "The strategy it was made from isn't there any more",
            404
          );
        throw error;
      }
    );
    return { target, base };
  }

  // Refused before anything moves, on a day the strategy's rules don't let it buy
  function checkTradingDay({ rules }: StrategyRecord) {
    const waiting = findOffScheduleReason(rules, now());
    if (waiting) throw new StrategyError(waiting, 409);
  }

  const service = {
    getOwned,
    completeResearch,

    // Writes down a trade the person's wallet has already made: the lines come from the chain's own record of it. The first purchase of a
    // ready strategy starts it. One transaction is written once, however many times it is asked for.
    async recordTrade(
      ownerId: string,
      id: string,
      { lines, isClosing }: { lines: LedgerLine[]; isClosing?: boolean }
    ) {
      const [first] = lines;
      if (!first?.txHash || !first.wallet)
        throw new StrategyError("That trade has no receipt", 422);

      return retryFromFreshRead(async () => {
        const record = await getOwned(ownerId, id);
        if (record.ledger?.some(({ txHash }) => txHash === first.txHash))
          return record;
        if (record.status === "closed")
          throw new StrategyError("This strategy is closed", 409);
        if (
          record.funding?.from &&
          record.funding.from.toLowerCase() !== first.wallet!.toLowerCase()
        )
          throw new StrategyError(
            "That trade was made from another wallet than the strategy's",
            409
          );

        const isStarting = record.status === "draft";
        const isPurchase = lines.some(({ kind }) => kind === LEDGER_KIND.buy);
        if (isStarting && (record.stage !== "ready" || !isPurchase))
          throw new StrategyError("It isn't ready to trade", 409);
        if (!isStarting && record.funding?.mode !== "live")
          throw new StrategyError("It is a simulated strategy", 409);

        const ledger = [...(isStarting ? [] : getLedger(record)), ...lines];
        const positions = positionsOf(ledger);
        const deposited = ledger.reduce(
          (sum, { kind, usdc }) =>
            sum + (kind === LEDGER_KIND.deposit ? usdc : 0),
          0
        );
        const funding: Funding = {
          mode: "live",
          chainId: first.chainId,
          from: first.wallet,
          amount: deposited,
        };
        const traded: StrategyRecord = {
          ...record,
          ledger,
          ...positions,
          funding,
        };

        if (isStarting)
          return save({
            ...traded,
            status: "live",
            startedAt: first.at,
            events: appendEvent(record, "live"),
          });
        if (isClosing && !positions.holdings.length)
          return save({
            ...traded,
            status: "closed",
            closedAt: first.at,
            events: appendEvent(record, "closed"),
          });
        return save(traded);
      });
    },

    // Money put in, and bought into stocks that have room under the rules' cap. What can't be placed stays as cash.
    async addFunds(ownerId: string, id: string, amount: number) {
      const record = await getTestnetStrategy(ownerId, id);
      checkTradingDay(record);
      const quotes = await prices();
      const current = getLedger(record);
      const { holdings } = positionsOf(current);
      // Worth what the stocks are worth now, which is what the cap is measured against
      const valued = toPortfolio({
        ...record,
        holdings: holdings.map(holding => ({
          ...holding,
          value: holding.units * (quotes[holding.symbol] ?? holding.entryPrice),
        })),
        cash: positionsOf(current).cash,
      });
      const { buys } = splitDeposit(valued, amount, capOf(record));
      const { saved, lines } = await moveMoney(record, priceOf =>
        buildDepositLines(record, amount, buys, priceOf, now().toISOString())
      );
      return { record: saved, lines };
    },

    async removeFunds(ownerId: string, id: string, amount: number) {
      const record = await getTestnetStrategy(ownerId, id);
      const { saved, lines } = await moveMoney(record, () => [
        withdrawLine(record, amount, now().toISOString()),
      ]);
      return { record: saved, lines };
    },

    // A share of one stock, or of all of them when none is named, sold at today's price
    async sell(
      ownerId: string,
      id: string,
      { symbols, share }: { symbols?: string[]; share: number }
    ) {
      const record = await getTestnetStrategy(ownerId, id);
      const held = positionsOf(getLedger(record)).holdings.map(
        ({ symbol }) => symbol
      );
      const chosen = symbols?.length ? symbols : held;
      const { saved, lines } = await moveMoney(record, priceOf =>
        buildSaleLines(record, chosen, share, priceOf, now().toISOString())
      );
      return { record: saved, lines };
    },

    // A new strategy from one that has results, with some of its stocks taken out or put in, or its rules changed. It starts as a draft, to be
    // read and confirmed like any other; the one it was made from is untouched.
    async revise(ownerId: string, id: string, change: Change) {
      const base = await getOwned(ownerId, id);
      try {
        const revision = reviseOf(base, change, await market(), {
          at: now().toISOString(),
          idFor: name => `${toSlug(name)}-${random()}`,
        });
        return await save(revision);
      } catch (error) {
        if (error instanceof ReviseError)
          throw new StrategyError(error.message, 422);
        throw error;
      }
    },

    // A revision beside the strategy it was made from
    async compare(ownerId: string, id: string) {
      const revision = await getOwned(ownerId, id);
      if (!revision.basedOn)
        throw new StrategyError("It isn't a revision of another strategy", 409);
      const base = await getOwned(ownerId, revision.basedOn.id).catch(
        (error: unknown) => {
          if (error instanceof StrategyError && error.status === 404)
            throw new StrategyError(
              "The strategy it was made from isn't there any more",
              404
            );
          throw error;
        }
      );
      return compareRevision(revision, base);
    },

    // What putting a trading strategy back inside its band and its cap would trade, and the approval that applying it needs. Nothing is traded.
    async previewRebalance(ownerId: string, id: string) {
      const record = await getTestnetStrategy(ownerId, id);
      const shares = await readTargetShares(record, past);
      const plan = planRebalance(record, await quoteOf(), shares);
      const trades = plan.trades.map(({ symbol, side }) => `${side}:${symbol}`);
      const approval = plan.isNeeded
        ? await signApproval({
            ownerId,
            strategyId: id,
            action: "rebalance",
            revision: record.revision ?? 0,
            args: { trades },
          })
        : undefined;
      return { plan, approval };
    },

    // Makes the trades that were previewed. Refused unless the approval is for these trades and the strategy hasn't changed since, so it is
    // never something other than what was shown, and the same approval can't be used twice.
    async applyRebalance(
      ownerId: string,
      id: string,
      approval: string | undefined
    ) {
      const record = await getTestnetStrategy(ownerId, id);
      const shares = await readTargetShares(record, past);
      const plan = planRebalance(record, await quoteOf(), shares);
      const trades = plan.trades.map(({ symbol, side }) => `${side}:${symbol}`);
      await checkApproval(approval, {
        ownerId,
        strategyId: id,
        action: "rebalance",
        revision: record.revision ?? 0,
        args: { trades },
      });
      const isBuying = plan.trades.some(({ side }) => side === TRADE_SIDE.buy);
      if (isBuying) checkTradingDay(record);
      if (!plan.isNeeded)
        throw new StrategyError(
          "Nothing needs trading now: every stock is inside its band and its cap",
          409
        );
      const lines = rebalanceLines(plan, now().toISOString());
      const saved = await save(withLines(record, lines));
      return { record: saved, lines, plan };
    },

    // What starting a revision with the money of the strategy it was made from would do
    async previewSwitch(ownerId: string, id: string) {
      const { target, base } = await getSwitchable(ownerId, id);
      const plan = await switchPlan(base, target);
      if (plan.spend < MIN_BUY_AMOUNT)
        throw new StrategyError(
          "There isn't enough in the strategy to start another with",
          409
        );
      const approval = await signApproval({
        ownerId,
        strategyId: id,
        action: "switch",
        revision: target.revision ?? 0,
        args: { from: base.id, fromRevision: base.revision ?? 0 },
      });
      return {
        from: { id: base.id, name: base.name },
        to: { id: target.id, name: target.name },
        ...plan,
        approval,
      };
    },

    // Closes the strategy and starts its revision with what came of it. Both are checked before either is done, so a refusal leaves both as they were.
    async applySwitch(
      ownerId: string,
      id: string,
      approval: string | undefined
    ) {
      const { target, base } = await getSwitchable(ownerId, id);
      checkTradingDay(target);
      await checkApproval(approval, {
        ownerId,
        strategyId: id,
        action: "switch",
        revision: target.revision ?? 0,
        args: { from: base.id, fromRevision: base.revision ?? 0 },
      });
      const plan = await switchPlan(base, target);
      if (plan.spend < MIN_BUY_AMOUNT)
        throw new StrategyError(
          "There isn't enough in the strategy to start another with",
          409
        );

      const { takenOut } = await service.close(ownerId, base.id);
      try {
        const live = await service.goLive(ownerId, id, plan.spend, {
          mode: "testnet",
        });
        return {
          record: live,
          from: base.id,
          takenOut,
          started: plan.spend,
          leftOver: takenOut - withFee(plan.spend),
        };
      } catch (error) {
        const why =
          error instanceof Error ? error.message : "it couldn't start";
        throw new StrategyError(
          `${base.name} was closed and ${takenOut.toFixed(2)} USDC taken out of it, but ${target.name} didn't start: ${why}. Start it with that amount`,
          409
        );
      }
    },

    // Ends a trading strategy: everything it holds is sold at today's prices and the cash is taken out, so nothing is left in it. It is kept, to
    // read, as a closed strategy; only a strategy with nothing in it can be deleted.
    async close(ownerId: string, id: string) {
      // A wallet's strategy that holds nothing has no money to move, so it is closed here. One that holds stocks is closed by selling them.
      const current = await getOwned(ownerId, id);
      const isEmptyWallet =
        current.status === "live" &&
        current.funding?.mode === "live" &&
        !positionsOf(getLedger(current)).holdings.length;
      if (isEmptyWallet) {
        const saved = await save({
          ...current,
          status: "closed",
          closedAt: now().toISOString(),
          events: appendEvent(current, "closed"),
        });
        return { record: saved, lines: [], takenOut: 0 };
      }

      const record = await getTestnetStrategy(ownerId, id);
      const quotes = await prices();
      const paid = new Map(
        record.holdings.map(({ symbol, entryPrice }) => [symbol, entryPrice])
      );
      const priceOf = (symbol: string) => quotes[symbol] ?? paid.get(symbol);
      try {
        const at = now().toISOString();
        const { holdings } = positionsOf(getLedger(record));
        const sales = holdings.length
          ? buildSaleLines(
              record,
              holdings.map(({ symbol }) => symbol),
              1,
              priceOf,
              at
            )
          : [];
        const { cash } = positionsOf(getLedger(withLines(record, sales)));
        const takeOut =
          cash > 0 ? [withdrawLine(withLines(record, sales), cash, at)] : [];
        const lines = [...sales, ...takeOut];
        const saved = await save({
          ...withLines(record, lines),
          status: "closed",
          closedAt: at,
          events: appendEvent(record, "closed"),
        });
        return { record: saved, lines, takenOut: cash };
      } catch (error) {
        if (error instanceof LedgerError)
          throw new StrategyError(error.message, 400);
        throw error;
      }
    },

    // Puts a strategy in the trash, where it is kept for TRASH_DAYS and can be put back. One that is still trading holds money, so it is closed
    // first: nothing with money in it is ever deleted.
    async remove(ownerId: string, id: string) {
      const record = await getOwned(ownerId, id);
      if (record.status === "live") {
        const { holdings, cash } = positionsOf(getLedger(record));
        const stocks = `${holdings.length} stock${holdings.length === 1 ? "" : "s"}`;
        throw new StrategyError(
          `It is still trading: it holds ${stocks} and ${cash.toFixed(2)} USDC in cash. Close it first, which sells everything and takes the cash out`,
          409
        );
      }
      return save({ ...record, deletedAt: now().toISOString() });
    },

    async restore(ownerId: string, id: string) {
      const record = await getRemoved(ownerId, id);
      return save({ ...record, deletedAt: undefined });
    },

    async listRemoved(ownerId: string) {
      return store.listRemoved(ownerId);
    },

    // Deletes what is in the trash for good, with its chat, activity and ledger. The person has to give its name, so it can't be done by a slip.
    async purge(ownerId: string, id: string, confirmName: string) {
      const record = await getRemoved(ownerId, id);
      if (confirmName.trim() !== record.name)
        throw new StrategyError(
          "Type the strategy's name to delete it for good",
          400
        );
      await store.purge(id);
    },

    // What has been in the trash longer than TRASH_DAYS is deleted for good. Says how many.
    async purgeExpired() {
      const cutoff = new Date(
        now().getTime() - TRASH_DAYS * 24 * 60 * 60 * 1000
      );
      const expired = await store.removedBefore(cutoff);
      for (const { id } of expired) await store.purge(id);
      return expired.length;
    },

    // `rules` are the ones to start from, when the idea has been read already by whoever is making the strategy (an AI of the person's): they
    // are held to what editRules asks, and are said to be that AI's. Without them the idea is read here.
    // `isDesignedLive` starts it blank, to be designed by the person's AI while they watch (features/design); otherwise it is designed here
    // and now, from the idea's words.
    async create(
      ownerId: string,
      brief: string,
      options: {
        rules?: RuleSpec[];
        setBy?: RulesSetBy;
        isDesignedLive?: boolean;
      } = {}
    ) {
      const text = brief.trim();
      if (!text)
        throw new StrategyError("Write what you want this strategy to do", 400);
      if (text.length > BRIEF_MAX_LENGTH)
        throw new StrategyError(
          `Keep the idea under ${BRIEF_MAX_LENGTH} characters`,
          400
        );
      // An order to just buy needs no design, unless whoever is making it has rules of their own
      const stocks = await market();
      const plainBuy = options.rules ? undefined : readPlainBuy(text, stocks);
      const { status, issues } = analyzeBrief(text);
      // A model reads any idea and asks about what is missing; the fixed rules need words they can read, or a company or kind of company named
      const namesSomething =
        findMentionedStocks(text, stocks).length > 0 ||
        findNamedItems(text).length > 0;
      const isUnreadable = status === "unreadable" && !namesSomething;
      if (isUnreadable && !options.isDesignedLive && !plainBuy)
        throw new StrategyError(
          "I couldn't find an investment idea in that. Say what to invest in",
          422
        );
      if (status === "unrealistic")
        throw new StrategyError(
          issues[0]?.message ?? "That can't be done as written",
          422
        );

      const repeated = findRepeatedKinds(options.rules ?? []);
      if (repeated.length)
        throw new StrategyError(explainRepeatedKinds(repeated), 400);

      const isDesignedLive = options.isDesignedLive && !plainBuy;
      const design = plainBuy
        ? buildPlainBuyDesign(text, plainBuy)
        : isDesignedLive
          ? createBlankDesign()
          : await pipeline.design(text, stocks);
      const stamp = now().toISOString();
      const record: StrategyRecord = {
        // A strategy designed live has no name yet, so its address is made from the first words of its idea
        id: `${toSlug(isDesignedLive ? takeFirstWords(text) : design.name)}-${random()}`,
        ownerId,
        brief: text,
        status: "draft",
        stage: isDesignedLive ? "designing" : "rules",
        holdings: [],
        cash: 0,
        events: [{ kind: "created", at: stamp }],
        createdAt: stamp,
        updatedAt: stamp,
        ...design,
      };
      if (options.rules)
        return save(withRules(record, options.rules, options.setBy));
      // With the amount said there is nothing left to ask, so it is ready to buy
      if (plainBuy?.amount)
        return save({
          ...record,
          stage: "ready",
          orders: buildBuyOrders(design, stocks),
        });
      return save(record);
    },

    // The design written for a strategy that was started blank, kept as what the person reads and confirms. Only one still being designed
    // takes it, so a design that finishes late can't undo rules the person has already started changing.
    async finishDesign(ownerId: string, id: string, design: Design) {
      const record = await getOwned(ownerId, id);
      if (record.stage !== "designing")
        throw new StrategyError("That strategy has already been designed", 409);
      return save({ ...record, ...design, stage: "rules" });
    },

    async rename(ownerId: string, id: string, name: string) {
      const record = await getOwned(ownerId, id);
      const next = cleanName(name);
      if (!next) throw new StrategyError("Give the strategy a name", 400);
      return save({
        ...record,
        name: next,
        strategy: { ...record.strategy, name: next },
      });
    },

    // New rules for a strategy that hasn't traded. If they were confirmed, the research on the old ones is dropped.
    async editRules(
      ownerId: string,
      id: string,
      rules: RuleSpec[],
      setBy?: RulesSetBy
    ) {
      return replaceRules(await getOwned(ownerId, id), rules, setBy);
    },

    // What the person gave when asked for what their idea didn't say, added to the rules and the summary beside them
    async fillSettings(
      ownerId: string,
      id: string,
      { rules, goal, horizon, include }: Answers
    ) {
      const record = await getOwned(ownerId, id);
      if (!isBeingLookedOver(record))
        throw new StrategyError(
          "Its rules are confirmed, so these questions are closed. Change the rule itself instead",
          409
        );
      const described = {
        ...record,
        summary: withPurpose(record.summary, { goal, horizon }),
      };
      // What they named may not be on Base: the rest of what they said is still kept
      const stocked = include
        ? withStocks(described, { include }, await market())
        : undefined;
      return replaceRules(stocked ?? described, [...record.rules, ...rules]);
    },

    // What it is for and what it invests in, said after the idea. Open until it trades, like the rules.
    async setFocus(ownerId: string, id: string, change: FocusChange) {
      const record = await getOwned(ownerId, id);
      if (!canChangeRules(record))
        throw new StrategyError(
          "What it invests in can be changed once it is designed and until it trades",
          409
        );
      const stocks = await market();
      const focused = withFocus(record, change, stocks);
      if (!focused)
        throw new StrategyError(explainNoChange(record, change, stocks), 422);
      if (isBeingLookedOver(record)) return save(focused);
      // A new goal in words leaves the research standing; other stocks or rules are not what was researched
      const isSameResearch =
        isDeepStrictEqual(focused.strategy, record.strategy) &&
        isDeepStrictEqual(focused.rules, record.rules);
      if (isSameResearch) return save(focused);
      await dropUnfinishedRun(record);
      return save(withoutResearch(focused));
    },

    // One rule set for a strategy that hasn't traded: added, or put in place of the one it says again. The others are left as they are.
    async addRule(
      ownerId: string,
      id: string,
      rule: RuleSpec,
      setBy?: RulesSetBy
    ) {
      return retryFromFreshRead(async () => {
        const record = await getOwned(ownerId, id);
        return replaceRules(record, withRule(record.rules, rule), setBy);
      });
    },

    // The rules a person names are taken out, and no others
    async removeRule(
      ownerId: string,
      id: string,
      match: RuleMatch,
      setBy?: RulesSetBy
    ) {
      return retryFromFreshRead(async () => {
        const record = await getOwned(ownerId, id);
        const left = withoutRule(record.rules, match);
        if (left.length === record.rules.length)
          throw new StrategyError(explainNoSuchRule(record.rules, match), 404);
        return replaceRules(record, left, setBy);
      });
    },

    // Makes a strategy ready to buy with no research and no backtest: its stocks in equal parts. `amount` is its budget, when the person
    // says it now. Research can still be asked for afterwards, for as long as it hasn't been bought.
    async skipResearch(ownerId: string, id: string, amount?: number) {
      const record = await getOwned(ownerId, id);
      if (!isUnresearched(record))
        throw new StrategyError(
          "Only a strategy with no research can be bought without it",
          409
        );
      const others = record.rules.filter(
        rule => rule.type !== RULE_TYPE.budget
      );
      const budgeted: StrategyRecord = amount
        ? {
            ...withRules(record, [
              ...others,
              { type: RULE_TYPE.budget, amount },
            ]),
            budget: amount,
          }
        : record;
      if (!budgeted.rules.some(rule => rule.type === RULE_TYPE.budget))
        throw new StrategyError("Say how much to put in", 400);
      const stocks = await market();
      const orders = await buildOrders(budgeted, stocks);
      if (!orders.length)
        throw new StrategyError(
          "It has no stocks that can be bought right now",
          422
        );
      return save({ ...budgeted, stage: "ready", orders });
    },

    async confirmRules(
      ownerId: string,
      id: string,
      context: ProduceContext = {},
      settings?: TestSettings
    ) {
      const record = await getOwned(ownerId, id);
      // Refused before the rules are locked, so connecting Sandworm and confirming works, rather than a locked strategy with no research
      if (
        producer?.needsSandworm &&
        !context.sandwormToken &&
        !context.submittedByAgent
      )
        throw new StrategyError("Connect Sandworm again, then confirm", 401);
      if (!isUnresearched(record))
        throw new StrategyError("Its rules are already confirmed", 409);
      // Nothing is assumed for the person, so the one thing the research can't go without is theirs to set
      if (!record.rules.some(rule => rule.type === RULE_TYPE.budget))
        throw new StrategyError(
          "Set a budget in the rules before you confirm them: how much this strategy may put in",
          400
        );
      if (!listSymbols(record.strategy.root).length)
        throw new StrategyError(
          "It has no stocks. Start again with an idea that says what to invest in",
          400
        );
      checkSettings(record, settings);
      // A period the idea asked for ("the last 90 days") is theirs, so it is tested unless they chose another
      const chosen = withIdeaPeriod(record.brief, settings);
      // The stand-in still makes the orders a trade would place; the findings come from the producer when there is one
      const stocks = await market();
      const research = await pipeline.research(record, stocks);
      // Its orders are in equal parts, so rules that split or rank replace them
      const orders = hasMethod(record.rules)
        ? await buildOrders(record, stocks)
        : research.orders;
      return save({
        ...record,
        stage: "researching",
        report: research.report,
        orders,
        research: beginRun(chosen),
        events: appendEvent(record, "researching"),
      });
    },

    // The same rules tested again with other settings: a new run beside the earlier ones, with the report and the stocks left as they are.
    // What is left out of `settings` is the standard, not what the run before had.
    async rerunBacktest(
      ownerId: string,
      id: string,
      context: ProduceContext = {},
      settings?: TestSettings
    ) {
      const record = await getOwned(ownerId, id);
      if (
        producer?.needsSandworm &&
        !context.sandwormToken &&
        !context.submittedByAgent
      )
        throw new StrategyError(
          "Connect Sandworm again, then run it again",
          401
        );
      if (!canRunAgain(record))
        throw new StrategyError(
          "Only a strategy with a finished backtest that isn't trading yet can run it again",
          409
        );
      checkSettings(record, settings);
      return save({
        ...record,
        stage: "researching",
        research: beginRun(settings),
        events: appendEvent(record, "researching"),
      });
    },

    // A run that stopped is set aside, and the strategy goes back to the result it had before it
    async keepEarlierResult(ownerId: string, id: string) {
      return retryFromFreshRead(async () => {
        const record = await getOwned(ownerId, id);
        const run = record.research;
        // An earlier run already showing under "researching" is what an interrupted try of this leaves behind
        const isLeftBehind = Boolean(run?.result);
        if (!isResearching(record) || !(run?.error || isLeftBehind))
          throw new StrategyError(
            "There is no stopped backtest to set aside",
            409
          );
        if (run?.error && !(await dropUnfinishedRun(record)))
          throw new StrategyError(
            "It has no earlier result to go back to. Try the backtest again",
            409
          );
        const earlier = await getOwned(ownerId, id);
        return save({ ...earlier, stage: "ready" });
      });
    },

    async finishResearch(ownerId: string, id: string) {
      const record = await getOwned(ownerId, id);
      if (record.stage === "ready") return record;
      if (!isResearching(record) || !record.report)
        throw new StrategyError("It isn't being researched", 409);
      // A real run isn't ended by the clock: it ends when its result comes in, so asking early finds it still going. Except one that Sandworm
      // does from here, which has gone so long that it isn't coming.
      if (record.research?.mode === "waiting")
        return isOverdue(record) ? stopRun(ownerId, id, TOO_LONG) : record;
      return finish(record);
    },

    // The server that was doing a run is gone (it was restarted), and a run that Sandworm does from here goes with it: said, so the person can
    // start it again, rather than leaving the strategy "researching" for good. Does nothing for anything else.
    async interruptRun(ownerId: string, id: string) {
      const record = await getOwned(ownerId, id);
      return isSandwormRun(record) ? stopRun(ownerId, id, INTERRUPTED) : record;
    },

    // Does a waiting run's work, when its producer can. Run after the request that confirmed the rules has been answered: it takes a while,
    // and what goes wrong is kept on the run for the person to see, never thrown at no one.
    async produce(ownerId: string, id: string, context: ProduceContext) {
      if (!producer?.run) return;
      const record = await getOwned(ownerId, id);
      if (!isResearching(record) || record.research?.mode !== "waiting") return;
      const { startedAt } = record.research;
      const isThisRun = (fresh: StrategyRecord) =>
        isResearching(fresh) && fresh.research?.startedAt === startedAt;
      // Progress only tells the person where the run is, so one that is out of date is dropped, not forced in over what came after
      const saveProgress = async (steps: AgentStep[]) => {
        try {
          await retryFromFreshRead(async () => {
            const fresh = await getOwned(ownerId, id);
            const isBehind =
              countDoneSteps(steps) < countDoneSteps(fresh.research?.progress);
            if (isThisRun(fresh) && fresh.research && !isBehind)
              await save({
                ...fresh,
                research: { ...fresh.research, progress: steps },
              });
          });
        } catch (error) {
          if (!(error instanceof StrategyConflict)) throw error;
        }
      };
      try {
        const finished = await store.countFinishedRuns(id);
        const tried = finished + 1;
        await completeResearch(
          ownerId,
          id,
          await producer.run(record, {
            ...context,
            tried,
            progress: saveProgress,
          }),
          startedAt
        );
      } catch (error) {
        console.error("Research failed", error);
        // What is safe to say is said as it is; anything else is said in full only while building the app, where it is what is needed
        const known =
          error instanceof ResearchFailure || !settings().isProduction;
        const reason =
          error instanceof Error && known
            ? error.message
            : "Something went wrong on our side";
        await retryFromFreshRead(async () => {
          const fresh = await getOwned(ownerId, id);
          if (!isThisRun(fresh) || !fresh.research) return;
          await save({
            ...fresh,
            research: {
              ...fresh.research,
              error: `The research stopped: ${reason}`,
            },
          });
        });
        await publishWritten(ownerId, id);
      }
    },

    // A run that stopped is started again from the beginning, as the person asked for it. Only one that has failed, so a run that is going
    // can't be doubled.
    async retryResearch(
      ownerId: string,
      id: string,
      context: ProduceContext = {}
    ) {
      const record = await getOwned(ownerId, id);
      if (
        producer?.needsSandworm &&
        !context.sandwormToken &&
        !context.submittedByAgent
      )
        throw new StrategyError("Connect Sandworm again, then try again", 401);
      if (
        !isResearching(record) ||
        record.research?.mode !== "waiting" ||
        !record.research.error
      )
        throw new StrategyError(
          "There is no stopped research to try again",
          409
        );
      return save({
        ...record,
        research: {
          startedAt: now().toISOString(),
          mode: "waiting",
          runner: record.research.runner,
          settings: record.research.settings,
        },
      });
    },

    // Strategies whose research an agent from outside is being waited on for
    async waitingForResearch(ownerId: string) {
      const records = await store.list(ownerId);
      return records.filter(
        record =>
          isResearching(record) &&
          record.research?.mode === "waiting" &&
          !record.research.result
      );
    },

    settle,

    // Everything this person has made, newest first, each brought up to date
    async list(ownerId: string) {
      return Promise.all((await store.list(ownerId)).map(settle));
    },

    async goLive(
      ownerId: string,
      id: string,
      spend: number,
      funding: Omit<Funding, "amount">
    ) {
      const record = await getOwned(ownerId, id);
      if (record.status !== "draft" || record.stage !== "ready")
        throw new StrategyError("It isn't ready to trade", 409);
      checkTradingDay(record);
      const { plan, holdings, total } = fill(record, spend);
      if (spend < MIN_BUY_AMOUNT || spend > plan + 0.005)
        throw new StrategyError(
          "That amount is outside what the plan can spend",
          400
        );

      return save({
        ...record,
        status: "live",
        holdings,
        cash: 0,
        funding: { ...funding, amount: total },
        events: appendEvent(record, "live"),
        startedAt: now().toISOString(),
      });
    },
  };
  return service;
}

export type StrategyService = ReturnType<typeof createStrategyService>;
