import { RANKING, SPLIT_BY } from "@/features/strategies/rules/method-rules";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// The only ways of splitting money, ranking stocks and limiting losses that may be suggested. Each says what it does, what stands behind it,
// when it fails and who it suits. A model chooses among these and explains; the code runs them.

export type Method = {
  id: string;
  kind: "split" | "ranking" | "loss";
  name: string;
  does: string;
  evidence: string;
  source?: string;
  failsWhen: string;
  suits: string;
  // What setting it takes, as the rule to add. Missing for the standard, which is no rule.
  rule?: Record<string, unknown>;
};

/// Said beside every ranking: the research behind them is not about a handful of stocks held one way
export const RANKING_CAVEAT =
  "A ranking describes how stocks have done, not what comes next. The research behind rankings uses hundreds of stocks, often betting against the worst too; holding a few, long only, can behave quite differently.";

export const PLAYBOOK: Method[] = [
  {
    id: "equal-parts",
    kind: "split",
    name: "Equal parts",
    does: "The same money in every stock. This is the standard.",
    evidence:
      "Cleverer splits rarely beat it on days they weren't fitted to (DeMiguel, Garlappi and Uppal, 2009).",
    failsWhen:
      "One very volatile stock carries most of the ups and downs. With real skill at forecasting, a fitted split can do better.",
    suits:
      "Anyone without a strong reason to think some of the stocks will do better.",
  },
  {
    id: "less-in-what-swings-more",
    kind: "split",
    name: "Less in what swings more",
    does: "More money in the calmer stocks and less in the jumpy ones, so each moves the total about as much.",
    evidence:
      "How much a stock swings is far easier to foresee than what it returns, so this evens out where the risk comes from.",
    failsWhen:
      "A calm stock turns volatile without warning. It does not raise returns.",
    suits: "Stocks that swing very differently from one another.",
    rule: { type: RULE_TYPE.split, by: SPLIT_BY.volatility },
  },
  {
    id: "cap-per-stock",
    kind: "split",
    name: "A limit on each stock",
    does: "No stock may be more than a set share; what the limit leaves out stays in cash.",
    evidence: "It bounds what one company's bad news can cost.",
    failsWhen:
      "The stocks move together, so many small holdings are still close to one bet. It doesn't lower market risk.",
    suits: "Few stocks, or one you believe in more than you should.",
    rule: { type: RULE_TYPE.maxWeight, limit: 0.25 },
  },
  {
    id: "momentum",
    kind: "ranking",
    name: "Best by 12-month return",
    does: "Holds the stocks that returned most over the last 12 months, leaving out the latest one.",
    evidence:
      "Winners have tended to keep winning for some months (Jegadeesh and Titman).",
    source: "https://www.nber.org/system/files/working_papers/w7159/w7159.pdf",
    failsWhen:
      "Sharp crashes, above all as a market turns up after a fall (Daniel and Moskowitz).",
    suits: "Someone who accepts sudden, deep falls and trades each month.",
    rule: { type: RULE_TYPE.pickTop, by: RANKING.momentum, count: 3 },
  },
  {
    id: "trend",
    kind: "ranking",
    name: "Furthest above its own trend",
    does: "Holds the stocks that stand furthest above their 200-day average.",
    evidence:
      "Strong in futures markets, disputed since, and weaker for single stocks.",
    source: "https://papers.ssrn.com/abstract=2089463",
    failsWhen: "A sideways market, where it buys high and sells low.",
    suits: "Someone who would rather leave a falling stock than wait it out.",
    rule: { type: RULE_TYPE.pickTop, by: RANKING.trend, count: 3 },
  },
  {
    id: "calmest",
    kind: "ranking",
    name: "Calmest",
    does: "Holds the stocks that have swung least over the last 3 months.",
    evidence: "It says how rough each has been lately.",
    failsWhen: "Calm ends. It says nothing about return.",
    suits: "Someone who would rather sleep than chase the fastest risers.",
    rule: { type: RULE_TYPE.pickTop, by: RANKING.volatility, count: 3 },
  },
  {
    id: "quality",
    kind: "ranking",
    name: "Most profitable for their size",
    does: "Holds the companies with the most gross profit for each dollar of assets, from their filed accounts.",
    evidence:
      "Profitable companies have tended to do better than unprofitable ones at the same price (Novy-Marx).",
    source: "https://www.ivey.uwo.ca/media/3775548/novy-marx.pdf",
    failsWhen:
      "It can trail for years, above all when the market favours companies not yet earning. Banks and some others report no gross profit, so they are never picked.",
    suits: "Someone holding for years who wants strong businesses.",
    rule: { type: RULE_TYPE.pickTop, by: RANKING.quality, count: 3 },
  },
  {
    id: "value",
    kind: "ranking",
    name: "Cheapest for what they earn",
    does: "Holds the companies whose last 12 months of earnings are largest against their price.",
    evidence:
      "Cheaper shares have tended to do better over long stretches (Basu, 1977; Fama and French, 1992).",
    failsWhen:
      "A share is cheap because the business is getting worse, and it can trail for many years while expensive ones keep rising.",
    suits: "Someone patient, who can watch others do better for a long while.",
    rule: { type: RULE_TYPE.pickTop, by: RANKING.value, count: 3 },
  },
  {
    id: "scorecard",
    kind: "ranking",
    name: "Best on the scorecard",
    does: "Holds the companies marked highest across their price, their business and what they earn for their price.",
    evidence:
      "Cheapness and momentum have tended to make up for each other (Asness, Moskowitz and Pedersen). This way of marking them has not been studied.",
    source: "https://doi.org/10.1111/jofi.12021",
    failsWhen:
      "The parts can point different ways and one mark hides it. It reads what has happened, and can trail for years.",
    suits: "Someone who would rather not judge a company by one thing.",
    rule: { type: RULE_TYPE.pickTop, by: RANKING.score, count: 3 },
  },
  {
    id: "stop-loss",
    kind: "loss",
    name: "Selling after a fall",
    does: "Sells a stock, or everything, once it has fallen a set amount.",
    evidence:
      "It helps only when falls tend to continue; on prices that wander it lowers return (Kaminski and Lo).",
    source: "https://dspace.mit.edu/handle/1721.1/114876",
    failsWhen: "A quick fall that recovers: it sells low and misses the rise.",
    suits: "Someone who would otherwise sell in a panic at a worse point.",
    rule: { type: RULE_TYPE.portfolioStop, limit: 0.2 },
  },
];
