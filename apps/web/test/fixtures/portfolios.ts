// eslint-disable-next-line no-restricted-imports -- a fixture draws with the same made-up line as the app's benchmarks
import { makeSeries } from "@/_mockdata/series";
import type { Holding, Portfolio } from "@/types/portfolios";

const round = (value: number, places = 2) =>
  Math.round(value * 10 ** places) / 10 ** places;

const REFERENCE_PRICES: Record<string, number> = {
  AAPLc: 342.56,
  GOOGLc: 265.29,
  NVDAc: 125.53,
  METAc: 570,
  SPCXc: 136.45,
  AMZNc: 246.82,
  TTWOc: 209.6,
  SKHYc: 109.9,
  SNDKc: 670,
  ANTc: 92.51,
  TSLAc: 345.82,
  CRCLc: 50.13,
  MSTRc: 82.42,
  LLYc: 1356,
  NFLXc: 57.14,
  BCOINc: 106.62,
};

function createHolding(symbol: string, cost: number, rise: number): Holding {
  const price = REFERENCE_PRICES[symbol] ?? 100;
  const entryPrice = round(price / (1 + rise));
  const units = round(cost / entryPrice, 4);
  return {
    symbol,
    units,
    entryPrice,
    cost: round(units * entryPrice),
    value: round(units * price),
  };
}

// Strategies for the tests to draw: the app has none of its own
export const portfolioFixtures: Portfolio[] = [
  {
    id: "robotics-20",
    name: "Robotics, capped at 20%",
    brief:
      "Grow 6,000 USDC with robotics over 3+ years. Max 20% in any one stock, only stocks with $100K+ liquidity on Base. I'd panic at −20%. Ask before buying.",
    status: "live",
    holdings: [
      createHolding("NVDAc", 900, 0.041),
      createHolding("AMZNc", 900, 0.035),
      createHolding("GOOGLc", 900, 0.028),
      createHolding("TSLAc", 900, -0.048),
    ],
    cash: 2400,
    createdAt: "2026-11-18T14:55:00",
    startedAt: "2026-11-18T15:31:00",
    weekChange: 0.008,
    worstDip: -0.003,
    rules: { passing: 4, total: 4, checkedAt: "2026-11-20T09:00:00" },
    series: makeSeries(7, 0.12),
  },
  {
    id: "steady-leaders",
    name: "Steady leaders",
    brief:
      "Put 5,000 USDC into the strongest of 9 big stocks, held more evenly the steadier they are. Rebalance when one drifts, sell what falls out of favour, and if the whole strategy falls 30% from its high, sell everything and wait. Trade automatically.",
    status: "live",
    holdings: [
      createHolding("AAPLc", 1725, 0.021),
      createHolding("LLYc", 1335, 0.038),
      createHolding("AMZNc", 1135, -0.012),
      createHolding("METAc", 805, 0.016),
    ],
    cash: 150,
    createdAt: "2026-11-21T10:20:00",
    startedAt: "2026-11-21T10:48:00",
    weekChange: 0.006,
    worstDip: -0.004,
    series: makeSeries(61, 0.11),
  },
  {
    id: "big-tech-35",
    name: "Big tech, balanced",
    brief:
      "Grow 7,000 USDC in big tech over 3+ years. Max 35% in any one stock. I'd panic at −20%. Ask before buying.",
    status: "live",
    holdings: [
      createHolding("AAPLc", 1725, 0.043),
      createHolding("METAc", 1650, -0.045),
      createHolding("NFLXc", 1425, 0.032),
    ],
    cash: 2250,
    createdAt: "2026-11-12T13:40:00",
    startedAt: "2026-11-12T14:10:00",
    weekChange: 0.012,
    worstDip: -0.006,
    series: makeSeries(21, 0.1),
  },
  {
    id: "memory-space",
    name: "Memory and space",
    brief:
      "Put 3,800 USDC into memory chips and space for 3 years. Max 40% in one company. Ask before buying.",
    status: "live",
    holdings: [
      createHolding("SNDKc", 960, 0.125),
      createHolding("SKHYc", 900, -0.067),
      createHolding("SPCXc", 840, -0.143),
    ],
    cash: 1200,
    createdAt: "2026-11-14T10:05:00",
    startedAt: "2026-11-14T10:45:00",
    weekChange: -0.021,
    worstDip: -0.034,
    series: makeSeries(33, 0.14),
  },
  {
    id: "crypto-treasuries",
    name: "Crypto treasuries",
    brief:
      "Put 2,800 USDC into companies that hold crypto. Max 40% in one stock. Ask before buying.",
    status: "live",
    holdings: [
      createHolding("MSTRc", 840, 0.143),
      createHolding("CRCLc", 720, -0.083),
      createHolding("BCOINc", 600, -0.2),
    ],
    cash: 720,
    createdAt: "2026-11-16T15:50:00",
    startedAt: "2026-11-16T16:20:00",
    weekChange: 0.034,
    worstDip: -0.018,
    series: makeSeries(45, 0.18),
  },
  {
    id: "ai-chips-25",
    name: "AI chips, max 25%",
    brief:
      "Put 500 USDC into AI chips for 5 years. No more than 25% in one company.",
    status: "draft",
    stage: "ready",
    holdings: [],
    cash: 0,
    createdAt: "2026-11-19T09:12:00",
    note: "Idea written. Waiting for you to confirm the rules before research starts.",
    series: [],
  },
  {
    id: "robotics-8",
    name: "8 robotics at 15%+",
    brief: "Build me 8 robotics stocks, each at least 15% of the strategy.",
    status: "unbuildable",
    holdings: [],
    cash: 0,
    createdAt: "2026-11-20T08:30:00",
    rules: { passing: 3, total: 4, checkedAt: "2026-11-20T09:00:00" },
    constraint: { positions: 8, minimum: 0.15 },
    series: [],
  },
];
