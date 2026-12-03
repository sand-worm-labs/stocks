import type { RuleSpec } from "@/features/strategies/rules/spec";
import type {
  Stock,
  StockCategory,
} from "@/features/market/types/market.types";
import type { Order, Report } from "@/features/research/types/report.types";
import type { StrategyRow } from "@/features/strategies/types/rules.types";
import type { Strategy } from "@/features/strategies/types/strategy.types";

export type Market = { stocks: Stock[]; categories: StockCategory[] };

// What a strategy was built around, and who chose it. The stocks are the ones it was given to test; the coverage notice judges them, so it
// says what the chooser meant and not what a pattern found in the idea's words.
export type DesignFocus = {
  by: "ai" | "rules";
  include: string[];
  avoid: string[];
  symbols: string[];
};

export type Design = {
  name: string;
  rules: RuleSpec[];
  // Missing on a strategy designed before it was kept
  focus?: DesignFocus;
  strategy: Strategy;
  summary: StrategyRow[];
  assumption: string;
  budget: number;
};

// What a design is made from: the parts a writer chooses, the model or the rules read from the idea. The stocks, the strategy and the summary
// are filled in from it the same way for both (assemble.ts).
export type DesignDraft = {
  name: string;
  rules: RuleSpec[];
  goal?: string;
  horizon?: string;
  // What to build around and what to keep out, in words: themes, sectors, companies or tickers
  include: string[];
  avoid: string[];
  // The stocks the AI chose on Base, by symbol. Without them, stocks are picked from `include`.
  symbols?: string[];
  by: DesignFocus["by"];
  // What the writer wants the person to know about how it read the idea
  note?: string;
};

export type Research = { report: Report; orders: Order[] };

export interface Pipeline {
  design(brief: string, market: Market): Promise<Design>;
  research(
    design: Design & { brief: string },
    market: Market
  ): Promise<Research>;
}
