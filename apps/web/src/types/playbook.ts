// How stocks have behaved, what their companies reported, their marks on the scorecard and anything to be wary of, as the API says it
// (`GET /markets/measures`). A description of the past, never a forecast.

export type ScorePart = "price" | "business" | "value" | "insiders" | "news";

// How much each part counts: 0, 1 or 2
export type ScoreWeights = Record<ScorePart, number>;

export type Scorecard = {
  // Out of 100. Missing without a price or an account to go on.
  score?: number;
  parts: Partial<Record<ScorePart, number>>;
};

export type StockNews = {
  kind: string;
  text: string;
  date: string;
  url: string;
  // The source to credit for it
  via: string;
};

export type StockWarning = {
  level: "serious" | "notice";
  text: string;
  date: string;
  url: string;
  source: "SEC filing" | "News";
  via?: string;
};

// What directors and officers did with the company's shares lately, in people and dollars
export type InsiderDealings = {
  buyers: number;
  bought: number;
  sellers: number;
  sold: number;
  latestBuy?: { owner: string; date: string; url: string };
};

export type StockMeasure = {
  symbol: string;
  // Fractions. Missing when there isn't enough price history to work one out.
  momentum?: number;
  trend?: number;
  volatility?: number;
  worstFall?: number;
  // From the company's filed accounts: gross profit for its assets, how sales and earnings grew, what it owes of what it has, and earnings
  // for its price
  quality?: number;
  salesGrowth?: number;
  earningsGrowth?: number;
  owed?: number;
  earningsYield?: number;
  scorecard: Scorecard;
  insiders?: InsiderDealings;
  warnings: StockWarning[];
  goodNews: StockNews[];
  // Nothing found means little when a source wasn't read
  isFilingsChecked: boolean;
  isNewsChecked: boolean;
};

export type StockMeasures = {
  stocks: StockMeasure[];
  weights: ScoreWeights;
  together?: { average: number; warning?: string };
  note: string;
};
