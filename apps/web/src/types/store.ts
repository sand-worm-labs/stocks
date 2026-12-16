import type { DraftStage, PortfolioStatus } from "@/constants/portfolio";
import { type LedgerKind } from "@/lib/money/trade.constants";
import type { ResearchResult } from "@/lib/research/result";
import type { RuleSpec } from "@/lib/rules/spec";
import type { AgentStep } from "@/types/agent";
import type { Holding, PriceCheck } from "@/types/portfolios";
import type { Order, Report } from "@/types/report";
import type { StrategyRow } from "@/types/rules";
import type { Strategy } from "@/types/strategy";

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
  // Who does a waiting run: Sandworm's own agent (`sandworm`), or an agent from outside that hands the result back (`agent`)
  runner?: "sandworm" | "agent";
  result?: ResearchResult;
  error?: string;
  // Where a waiting run has got to, step by step, each with its notebook once there is one
  progress?: AgentStep[];
  // What it was asked to test over; left out, the standard 3 years
  settings?: { periodDays?: number };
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
  // For a trade the person's wallet made, its transaction
  txHash?: string;
};

// What a revision of a strategy says about itself: which strategy it was made from and what was changed
export type BasedOn = {
  id: string;
  name: string;
  number: number;
  changes: { kind: "remove" | "add"; symbol: string }[];
  // True when it was changed after seeing the results of the one it was made from
  afterResults: boolean;
};

export type StrategyRecord = {
  id: string;
  // How many times it has been saved, set by the store. A strategy that is changed is saved with the revision it was read at.
  revision?: number;
  // Which version of its rules and stocks this is, and the newest it has. Every version is kept whole by the API.
  version?: number;
  latestVersion?: number;
  // Who made it, by the id they signed in with. Everything that reads or changes a strategy checks this first.
  ownerId: string;
  name: string;
  brief: string;
  status: PortfolioStatus;
  closedAt?: string;
  stage: DraftStage;
  rules: RuleSpec[];
  strategy: Strategy;
  summary: StrategyRow[];
  assumption: string;
  budget: number;
  basedOn?: BasedOn;
  report?: Report;
  orders?: Order[];
  holdings: Holding[];
  cash: number;
  ledger?: LedgerLine[];
  funding?: Funding;
  // For a strategy bought from a wallet: what the test market's pools price its stocks at, sent by the API with the record and never kept
  poolPrices?: Record<string, number>;
  // And what is wrong with those prices, also sent by the API
  priceChecks?: PriceCheck[];
  research?: ResearchRun;
  events: StrategyEvent[];
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
};

export interface StrategyStore {
  list(ownerId: string): Promise<StrategyRecord[]>;
  get(id: string): Promise<StrategyRecord | undefined>;
  // Keeps the record and says which revision it now is. Refused (a StoreConflict) when the strategy has been saved since the revision the record
  // carries, so a save made from an old read can't undo what came after it.
  save(record: StrategyRecord): Promise<number>;
}
