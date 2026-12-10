import type { Strategy } from "@/types/strategy";

const LEADERS = ["NVDAc", "AMZNc", "GOOGLc", "METAc", "TSLAc", "AAPLc"];

export const sampleStrategy: Strategy = {
  name: "Trend and momentum",
  schedule: "weekly",
  root: {
    type: "if",
    condition: {
      left: { symbol: "AAPLc", indicator: { kind: "price" } },
      op: ">",
      right: { symbol: "AAPLc", indicator: { kind: "sma", days: 50 } },
    },
    then: {
      type: "group",
      name: "Ride the leaders",
      weighting: "specified",
      children: [
        {
          node: {
            type: "filter",
            pick: "top",
            count: 3,
            by: { kind: "return", days: 30 },
            from: LEADERS,
          },
          weight: 70,
        },
        { node: { type: "asset", symbol: "AAPLc" }, weight: 30 },
      ],
    },
    else: {
      type: "if",
      condition: {
        left: { symbol: "GOOGLc", indicator: { kind: "rsi", days: 14 } },
        op: "<",
        right: { value: 30 },
      },
      then: { type: "asset", symbol: "GOOGLc" },
      else: {
        type: "group",
        name: "Play it safe",
        weighting: "inverse-volatility",
        days: 20,
        children: [
          { node: { type: "asset", symbol: "AAPLc" } },
          { node: { type: "asset", symbol: "GOOGLc" } },
          { node: { type: "asset", symbol: "METAc" } },
        ],
      },
    },
  },
};

const STEADY_UNIVERSE = [
  "AAPLc",
  "GOOGLc",
  "NVDAc",
  "METAc",
  "AMZNc",
  "TSLAc",
  "NFLXc",
  "LLYc",
  "TTWOc",
];

export const steadyLeadersStrategy: Strategy = {
  name: "Steady leaders",
  schedule: "monthly",
  root: {
    type: "rebalance",
    drift: 0.05,
    every: "weekly",
    child: {
      type: "filter",
      pick: "top",
      count: 4,
      by: { kind: "return", days: 126 },
      from: STEADY_UNIVERSE,
      weighting: "inverse-volatility",
      days: 60,
    },
  },
};
