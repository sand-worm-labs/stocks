import type { TestSettings } from "@/features/research/test-settings";
import { type LedgerKind } from "@/features/money/trade.constants";
import type { DesignFocus } from "@/features/strategies/design/pipeline.types";
import type { DraftStage, PortfolioStatus } from "./strategy-status";
import type { ResearchResult } from "@/features/research/research-result";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { AgentStep } from "@/features/research/types/agent-step.types";
import type { Holding } from "./holding.types";
import type { Order, Report } from "@/features/research/types/report.types";
import type { StrategyRow } from "./rules.types";
import type { Strategy } from "./strategy.types";

// How a strategy was started. Testnet trading moves nothing. With a wallet, the person approved it to trade up to `amount` USDC from their own
// wallet, `from`, on `chainId`: the money stays in that wallet, and is never sent to us.
export type Funding = {
  mode: "testnet" | "live";
  amount: number;
  chainId?: number;
  from?: string;
  // The signed approval a wallet start rests on, kept so it can be checked later
  approval?: Approval;
};

type Approval = {
  message: string;
  signature: string;
  balance: number;
  expiresAt: string;
};

// One change to the stocks a strategy is about, made when it was revised
export type UniverseChange = { kind: "remove" | "add"; symbol: string };

// What a revision of a strategy says about itself: which strategy it was made from and what was changed. The one it was made from is never
// rewritten, so its results stay as they were and the two can be compared.
export type BasedOn = {
  id: string;
  name: string;
  // 2 for the first revision of a strategy, 3 for a revision of that, and so on
  number: number;
  changes: UniverseChange[];
  // True when the strategy it was made from already had results. A change made after seeing them can't be shown to help by testing it on the
  // same past: the stocks that lost were the ones dropped.
  afterResults: boolean;
};

export type StrategyEvent = {
  kind: "created" | "researching" | "ready" | "live" | "closed";
  at: string;
};

// The research on a strategy, which runs for a while on the agent's side. A "timed" run is the stand-in's: it is done when `readyAt` comes. A
// "waiting" run is a real one (Sandworm's, or an agent driving it): it is done when it reports its `result`, or fails with an `error`.
export type ResearchRun = {
  startedAt: string;
  readyAt?: string;
  mode?: "timed" | "waiting";
  // Who does a waiting run: Sandworm's own agent, started from here (`sandworm`), or an agent from outside that hands the result back (`agent`)
  runner?: "sandworm" | "agent";
  // What the person asked the test to run with, apart from the rules. A run that is tried again keeps it.
  settings?: TestSettings;
  result?: ResearchResult;
  error?: string;
  // Where a waiting run has got to, step by step, each with its notebook once there is one
  progress?: AgentStep[];
};

// One line of what happened to a strategy's cash and stocks. A buy or sell names the stock and the units (negative for a sale). `usdc` is the
// effect on the strategy's cash, fee included: what is spent is negative. The ledger is only ever added to; what is held, and the cash, are
// what it comes to.
export type LedgerLine = {
  kind: LedgerKind;
  symbol?: string;
  units?: number;
  price?: number;
  usdc: number;
  fee?: number;
  at: string;
  // For a trade the person's wallet made: its transaction, the chain it is on and the wallet that sent it
  txHash?: string;
  chainId?: number;
  wallet?: string;
};

export type StrategyRecord = {
  id: string;
  // How many times it has been saved, set by the store. A strategy that is changed is saved with the revision it was read at.
  revision?: number;
  // Which version of its rules and stocks this is, 1 for the first. Changing a researched strategy starts the next one, and every
  // earlier version keeps its rules, backtest, report and notebooks. Missing means the store's current one.
  version?: number;
  // The newest version it has. After going back to an earlier one, a change starts the version after this, so none is written over.
  latestVersion?: number;
  // Who made it, by the id they signed in with. Everything that reads or changes a strategy checks this first.
  ownerId: string;
  name: string;
  brief: string;
  status: PortfolioStatus;
  stage: DraftStage;
  rules: RuleSpec[];
  strategy: Strategy;
  summary: StrategyRow[];
  assumption: string;
  // What it was built around and who chose it. Missing on a strategy made before it was kept.
  focus?: DesignFocus;
  budget: number;
  // Set when this strategy is a revision of another
  basedOn?: BasedOn;
  report?: Report;
  orders?: Order[];
  holdings: Holding[];
  cash: number;
  ledger?: LedgerLine[];
  funding?: Funding;
  research?: ResearchRun;
  events: StrategyEvent[];
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  // When it was closed, and when it was put in the trash: each missing until it happens
  closedAt?: string;
  deletedAt?: string;
};

export interface StrategyStore {
  // What the person has, not counting what is in the trash
  list(ownerId: string): Promise<StrategyRecord[]>;
  // One strategy by its id, in the trash or not: a step decides what it is allowed to do with one that has been deleted
  get(id: string): Promise<StrategyRecord | undefined>;
  listRemoved(ownerId: string): Promise<StrategyRecord[]>;
  // The strategies that have been in the trash since before `cutoff`
  removedBefore(cutoff: Date): Promise<{ id: string; ownerId: string }[]>;
  // Deletes one for good, with everything that belongs to it
  purge(id: string): Promise<void>;
  // Keeps the record and says which revision it now is. Refused (a StoreConflict) when the strategy has been saved since the revision the record
  // carries, so a save made from an old read can't undo what came after it.
  save(record: StrategyRecord): Promise<number>;
  // Lets go of a backtest run that never finished, when an earlier one of the same rules did, so that one shows again. Says whether it did.
  dropUnfinishedRun(id: string, startedAt: string): Promise<boolean>;
  // How many backtests of this strategy have finished, of any version of it
  countFinishedRuns(id: string): Promise<number>;
}
