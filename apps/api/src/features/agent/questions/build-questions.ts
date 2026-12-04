import { isBuyable } from "@/features/market/stock";
import {
  BRIEF_GOALS,
  BRIEF_HORIZONS,
} from "@/features/strategies/brief/brief.constants";
import type { SettingField } from "@/features/strategies/brief/brief.types";
import {
  missingFields,
  type Settings,
} from "@/features/strategies/brief/follow-up";
import type { Market } from "@/features/strategies/design/pipeline.types";
import { MIN_BUY_AMOUNT } from "@/features/strategies/trading/trade.constants";

import type { Question, QuestionInput } from "../types/question.types";
import {
  BUDGET_SUGGESTIONS,
  GOAL_HINTS,
  LEAST_LIMIT,
  LOSS_LIMIT_SUGGESTIONS,
  MAX_WEIGHT_SUGGESTIONS,
  PLAIN_WORDING,
} from "./question.constants";

const choice = (values: readonly string[]): QuestionInput => ({
  kind: "choice",
  options: values.map(value => ({
    value,
    label: value,
    hint: GOAL_HINTS[value],
  })),
  allowsOther: true,
});

const percent = (suggestions: number[]): QuestionInput => ({
  kind: "percent",
  min: LEAST_LIMIT,
  max: 1,
  suggestions,
});

// How each thing is answered. Nothing for stocks when the market can't be read, as there would be none to pick.
function inputFor(
  field: SettingField,
  market: Market
): QuestionInput | undefined {
  switch (field) {
    case "budget":
      return {
        kind: "money",
        currency: "USDC",
        min: MIN_BUY_AMOUNT,
        suggestions: BUDGET_SUGGESTIONS,
      };
    case "goal":
      return choice(BRIEF_GOALS);
    case "horizon":
      return choice(BRIEF_HORIZONS);
    case "portfolio-stop":
      return percent(LOSS_LIMIT_SUGGESTIONS);
    case "max-weight":
      return percent(MAX_WEIGHT_SUGGESTIONS);
    case "stocks": {
      // Only what can be bought is offered: a pick that is then refused is a question asked for nothing
      const buyable = market.stocks.filter(isBuyable);
      if (!buyable.length) return undefined;
      const options = buyable.map(({ symbol, name }) => ({
        value: symbol,
        label: symbol,
        hint: name,
      }));
      return { kind: "stocks", options };
    }
  }
}

/// A question for each thing the person has still to choose, written without a model: plain words, and nothing recommended
export function questionsFor(settings: Settings, market: Market): Question[] {
  return missingFields(settings).flatMap(field => {
    const input = inputFor(field, market);
    if (!input) return [];
    return [{ id: field, field, ...PLAIN_WORDING[field], input }];
  });
}
