import { describe, expect, it } from "vitest";

import {
  buildWalletHistory,
  computeReturns,
  sumLines,
} from "@/lib/money/history";
import { changeOver, computeProfit } from "@/lib/money/performance";
import { markToMarket } from "@/lib/money/valuation";
import { toPortfolio } from "@/lib/strategies/portfolio";
import type { LedgerLine, StrategyRecord } from "@/types/store";

const at = "2026-11-30T15:11:21.000Z";
const NOW = new Date("2026-11-30T15:20:00.000Z").getTime();
const buy = (symbol: string, units: number): LedgerLine => ({
  kind: "buy",
  symbol,
  units,
  price: 25 / units,
  usdc: -25,
  at,
});

// The purchase that showed +186%: 100 USDC across four stocks, 25 of them into SNDKc, whose test pool was priced at the share (85) while the
// real token, standing for 8 shares since a split, traded at 716
const buys = [
  buy("SNDKc", 0.29286165),
  buy("TTWOc", 0.1084802),
  buy("ORCLc", 0.23310805),
  buy("MRVLc", 0.17778201),
];
const ledger: LedgerLine[] = [{ kind: "deposit", usdc: 100, at }, ...buys];
const pools = { SNDKc: 85.33, TTWOc: 230.46, ORCLc: 107.26, MRVLc: 140.56 };
const realMarket = [
  { symbol: "SNDKc", price: 716.65 },
  { symbol: "TTWOc", price: 233.59 },
  { symbol: "ORCLc", price: 110.12 },
  { symbol: "MRVLc", price: 143.83 },
];
const record = {
  id: "s",
  name: "S",
  brief: "",
  status: "live",
  stage: "ready",
  createdAt: at,
  startedAt: at,
  cash: 0,
  funding: { mode: "live", amount: 100 },
  ledger,
  holdings: buys.map(({ symbol, units, price }) => ({
    symbol: symbol!,
    units: units!,
    entryPrice: price!,
    cost: 25,
    value: 25,
  })),
  poolPrices: pools,
} as unknown as StrategyRecord;

describe("a strategy bought from a wallet", () => {
  const portfolio = toPortfolio(record);

  it("is valued at its pools, and a live market price can't change that", () => {
    expect(computeProfit(portfolio)).toBeCloseTo(0, 0);
    expect(computeProfit(markToMarket(portfolio, realMarket))).toBeCloseTo(
      0,
      0
    );
  });

  it("is drawn from its own trades and pools", () => {
    const line = buildWalletHistory(ledger, pools, NOW)!;
    expect(line.map(({ value }) => Math.round(value))).toEqual([100, 100]);
    expect(changeOver(line)).toBeCloseTo(0, 2);
  });

  it("stays at what was paid for a stock whose pool couldn't be read", () => {
    const unread = toPortfolio({ ...record, poolPrices: {} });
    expect(computeProfit(unread)).toBeCloseTo(0, 6);
  });
});

describe("money put in or taken out", () => {
  const later = "2026-11-30T15:15:00.000Z";
  const more: LedgerLine[] = [
    ...ledger,
    { kind: "deposit", usdc: 100, at: later },
    {
      kind: "buy",
      symbol: "TTWOc",
      units: 100 / 230.46,
      price: 230.46,
      usdc: -100,
      at: later,
    },
  ];

  it("is not a return: adding as much again doubles the value and gains nothing", () => {
    const line = buildWalletHistory(more, pools, NOW)!;
    expect(line.at(-1)!.value).toBeCloseTo(200, 0);
    expect(changeOver(line)).toBeCloseTo(0, 2);
    expect(
      changeOver(sumLines([line, buildWalletHistory(ledger, pools, NOW)!]))
    ).toBeCloseTo(0, 2);
  });

  it("leaves a real move as it was", () => {
    const points = [
      { label: "", time: 1, value: 100 },
      { label: "", time: 2, value: 160, flow: 50 },
      { label: "", time: 3, value: 176 },
    ];
    expect(computeReturns(points).map(gain => Number(gain.toFixed(3)))).toEqual(
      [0, 0.1, 0.21]
    );
  });
});
