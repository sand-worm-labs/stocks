import { Json } from "@/common/types/json";
import type { LedgerLine } from "@/features/money/kept-ledger";

// A strategy as the Next app holds it, and as it is sent here to be kept: one document, spread over the tables when it is saved.
export type Holding = {
  symbol: string;
  units: number;
  entryPrice: number;
  cost: number;
  value: number;
};

export type EventKind = "created" | "researching" | "ready" | "live" | "closed";

export type StrategyRecord = {
  id: string;
  // How many times it has been saved. A save of one that exists has to carry the revision it was read at, and is refused if it has moved on since.
  revision?: number;
  // Which version of its rules and stocks this is. A record without one is saved as the version that is current.
  version?: number;
  // The newest version it has, set when it is read
  latestVersion?: number;
  ownerId: string;
  name: string;
  brief: string;
  status: string;
  stage: string;
  rules: Json[];
  strategy: Json;
  summary: Json[];
  assumption: string;
  focus?: Json;
  budget: number;
  // Set when the strategy is a revision of another; it never changes once set
  basedOn?: Json;
  report?: Json;
  orders?: Json[];
  holdings: Holding[];
  // Everything that happened to the strategy's money, oldest first; only ever added to
  ledger?: {
    kind: LedgerLine["kind"];
    symbol?: string;
    units?: number;
    price?: number;
    usdc: number;
    fee?: number;
    at: string;
    txHash?: string;
    chainId?: number;
    wallet?: string;
  }[];
  cash: number;
  funding?: {
    mode: "testnet" | "live";
    amount: number;
    chainId?: number;
    from?: string;
    approval?: {
      message: string;
      signature: string;
      balance: number;
      expiresAt: string;
    };
  };
  research?: {
    startedAt: string;
    readyAt?: string;
    mode?: "timed" | "waiting";
    runner?: "sandworm" | "agent";
    settings?: Json;
    result?: Json;
    error?: string;
    progress?: Json;
  };
  events: { kind: EventKind; at: string }[];
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  closedAt?: string;
  deletedAt?: string;
};
