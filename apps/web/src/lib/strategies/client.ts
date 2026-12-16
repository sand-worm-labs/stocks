import { RULES_SAVED_EVENT } from "@/constants/rules";
import { TRADE_SIDE, type TradeSide } from "@/lib/money/trade.constants";
import type { RuleSpec } from "@/lib/rules/spec";
import { askToConnectSandworm, needsConnect } from "@/lib/sandworm/connect";
import type { AgentStep } from "@/types/agent";
import type { TestPlan, TestSettings } from "@/types/backtest-plan";
import type { IdeaCoverage } from "@/types/coverage";
import type { Backtest, Backtests, Versions } from "@/types/versions";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    // Set when the app can do something about it, such as asking the person first
    readonly code?: string
  ) {
    super(message);
  }
}

// What the person is told when the request never got an answer: the connection dropped, or the app's server was busy or restarting.
// The browser's own words for it ("NetworkError when attempting to fetch resource", "Failed to fetch") mean nothing to them.
export const UNREACHABLE =
  "Couldn't reach Sandworm Stocks just now. Check your connection and try again.";

// The request, or an ApiError saying it never got an answer. The status is 0, as no answer came.
async function reach(path: string, init: RequestInit) {
  try {
    return await fetch(path, init);
  } catch {
    throw new ApiError(UNREACHABLE, 0);
  }
}

export async function call<T>(
  path: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown
): Promise<T> {
  // The content type goes only with a body: the API refuses a JSON content type with nothing in it, which is what Confirm, Retry and the
  // other buttons with nothing to send would otherwise be answered with
  const hasBody = body !== undefined;
  const response = await reach(path, {
    method,
    headers: hasBody ? { "Content-Type": "application/json" } : undefined,
    body: hasBody ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  };
  if (!response.ok) {
    const message = data.error ?? "Something went wrong. Try again in a moment";
    if (needsConnect(response.status, message)) askToConnectSandworm();
    throw new ApiError(message, response.status, data.code);
  }
  return data as T;
}

// It starts blank and is designed by the person's AI on its page, while they watch (lib/design)
export const createStrategy = (brief: string) =>
  call<{ id: string }>("/api/strategies", "POST", {
    brief,
    isDesignedLive: true,
  });
export const renameStrategy = (id: string, name: string) =>
  call<{ name: string }>(`/api/strategies/${id}`, "PATCH", { name });
export async function saveRules(id: string, rules: RuleSpec[]) {
  const kept = await call<unknown>(
    `/api/strategies/${encodeURIComponent(id)}/rules`,
    "PUT",
    { rules }
  );
  window.dispatchEvent(new Event(RULES_SAVED_EVENT));
  return kept;
}
// The rules are confirmed and the first backtest runs, with the settings given. What is left out is the standard.
export const confirmRules = (id: string, settings?: TestSettings) =>
  call<{ stage: string }>(`/api/strategies/${id}/confirm`, "POST", settings);
// What a backtest would run with, and why
export const readTestPlan = (id: string) =>
  call<TestPlan>(`/api/strategies/${id}/test-plan`, "GET");
export const rerunBacktest = (id: string, settings: TestSettings) =>
  call<{ stage: string }>(`/api/strategies/${id}/rerun`, "POST", settings);
// Sets aside a backtest that stopped and goes back to the result before it
export const keepEarlierResult = (id: string) =>
  call<{ stage: string }>(`/api/strategies/${id}/keep-earlier`, "POST");
// One rule added or put in place of the one it says again, the others left as they are
export async function setRule(id: string, rule: RuleSpec) {
  await call(`/api/strategies/${id}/rules`, "POST", { rule });
  window.dispatchEvent(new Event(RULES_SAVED_EVENT));
}
export async function removeRule(id: string, type: RuleSpec["type"]) {
  await call(`/api/strategies/${id}/rules/remove`, "POST", { rule: { type } });
  window.dispatchEvent(new Event(RULES_SAVED_EVENT));
}
export const skipResearch = (id: string, amount?: number) =>
  call<{ stage: string }>(`/api/strategies/${id}/skip-research`, "POST", {
    amount,
  });
export const retryResearch = (id: string) =>
  call<{ stage: string }>(`/api/strategies/${id}/retry`, "POST");
export const moveFunds = (
  id: string,
  direction: "add" | "remove",
  amount: number
) =>
  call<{ cash: number; bought: number }>(
    `/api/strategies/${id}/funds`,
    "POST",
    { direction, amount }
  );
export const sellStrategy = (id: string, share: number, symbols?: string[]) =>
  call<{ cash: number; received: number }>(
    `/api/strategies/${id}/sell`,
    "POST",
    { share, symbols }
  );
export const shareReport = (id: string) =>
  call<{ url: string }>(`/api/strategies/${id}/share`, "POST");

// What putting a strategy back inside its band and its cap would trade, and the approval that applying it needs
export type RebalancePreview = {
  plan: {
    isNeeded: boolean;
    value: number;
    drift: number;
    cap?: number;
    trades: {
      symbol: string;
      side: TradeSide;
      units: number;
      price: number;
      value: number;
      fee: number;
    }[];
    fees: number;
    after: { symbol: string; weight: number }[];
    cashAfter: number;
  };
  approval?: string;
};
export const previewRebalance = (id: string) =>
  call<RebalancePreview>(`/api/strategies/${id}/rebalance/preview`, "POST");
export const applyRebalance = (id: string, approval: string) =>
  call<{ traded: number }>(`/api/strategies/${id}/rebalance`, "POST", {
    approval,
  });
export const finishResearch = (id: string) =>
  call<{ stage: string; error?: string; progress?: AgentStep[] }>(
    `/api/strategies/${id}/ready`,
    "POST"
  );

// A trade from the person's wallet: what to buy or sell, planned by the API against the pools, and recorded by it from the chain afterwards
export type WalletTradeRequest = { slippageBps?: number } & (
  | {
      action: typeof TRADE_SIDE.buy;
      amount: number;
      symbols?: string[];
      // The person was told a pool is thinner than their rule allows, and still wants to buy
      buyThinPool?: boolean;
    }
  | {
      action: typeof TRADE_SIDE.sell;
      symbols?: string[];
      share?: number;
      amount?: number;
    }
  | { action: "close" }
  // What has drifted past its band or its cap sold, and what that frees spent on what is under its target
  | { action: "rebalance" }
);
export type WalletTradeLeg = {
  symbol: string;
  side: TradeSide;
  usdc: number;
  units: number;
  price: number;
  minimum: number;
  impact: number;
};
export type WalletTradePlan = {
  chainId: number;
  // The transactions the wallet sends, in order: any leave the trading contract needs, then the trade itself. A rebalance has two trades, each
  // marked, and each is recorded as it is mined.
  calls: {
    to: `0x${string}`;
    data: `0x${string}`;
    label: string;
    isTrade?: boolean;
  }[];
  legs: WalletTradeLeg[];
  total: number;
  // Said when part of what was asked is left out, and why
  note?: string;
};
export const planWalletTrade = (
  id: string,
  request: WalletTradeRequest & { wallet: string }
) =>
  call<WalletTradePlan>(
    `/api/strategies/${encodeURIComponent(id)}/wallet-trade/plan`,
    "POST",
    request
  );
export const confirmWalletTrade = (
  id: string,
  trade: { hash: string; isClosing?: boolean }
) =>
  call<{ status: string }>(
    `/api/strategies/${encodeURIComponent(id)}/wallet-trade/confirm`,
    "POST",
    trade
  );

// What the idea named that isn't on Base, and what the strategy tests instead. It comes with the rules, which is the call the page already has.
export const loadCoverage = async (id: string) =>
  (
    await call<{ coverage: IdeaCoverage }>(
      `/api/strategies/${encodeURIComponent(id)}/rules`,
      "GET"
    )
  ).coverage;

// Managing a strategy: closing one that is trading, putting it in the trash and back, and deleting it for good (which needs its name)
export const closeStrategy = (id: string) =>
  call<{ status: string; takenOut: number }>(
    `/api/strategies/${encodeURIComponent(id)}/close`,
    "POST"
  );
export const deleteStrategy = (id: string) =>
  call<{ deletedAt: string }>(
    `/api/strategies/${encodeURIComponent(id)}`,
    "DELETE"
  );
export const restoreStrategy = (id: string) =>
  call<{ ok: boolean }>(
    `/api/strategies/${encodeURIComponent(id)}/restore`,
    "POST"
  );
export const purgeStrategy = (id: string, confirmName: string) =>
  call<{ ok: boolean }>(
    `/api/strategies/${encodeURIComponent(id)}/purge`,
    "POST",
    { confirmName }
  );

export type TrashedStrategy = {
  id: string;
  name: string;
  brief: string;
  status: string;
  deletedAt: string;
  purgesAt: string;
};
export const loadTrash = () =>
  call<TrashedStrategy[]>("/api/strategies/trash", "GET");

export const getErrorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Try again in a moment";

// Every version of a strategy, each kept whole, and the Sources they share
export const listVersions = (id: string) =>
  call<Versions>(`/api/strategies/${encodeURIComponent(id)}/versions`, "GET");
// Every backtest it ran, newest first, each its own version
export const listBacktests = (id: string) =>
  call<Backtests>(`/api/strategies/${encodeURIComponent(id)}/backtests`, "GET");
// One backtest whole, to show an earlier one in the Backtest and Report panels
export const readBacktest = (id: string, runId: string) =>
  call<Backtest>(
    `/api/strategies/${encodeURIComponent(id)}/backtests/${encodeURIComponent(runId)}`,
    "GET"
  );
// Goes back to a kept version: its rules, stocks and results become the current ones. Nothing is deleted.
export const goToVersion = (id: string, version: number) =>
  call<Versions>(
    `/api/strategies/${encodeURIComponent(id)}/versions/use`,
    "POST",
    { version }
  );
