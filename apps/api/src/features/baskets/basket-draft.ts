import type { Stock } from "@/features/market/types/market.types";
import type { AgentBasket } from "@/infrastructure/agent-app/agent-basket";

import {
  MAX_BASKET_NAME,
  MAX_BASKET_STOCKS,
  MAX_BASKET_SYMBOL,
} from "./basket.constants";

/// What a model chose, held to what a basket can be: only stocks that can be bought, once each, and a name and symbol
/// that will be taken when it is saved
export function tidyDraft(draft: AgentBasket, buyable: Stock[]) {
  const onOffer = new Set(buyable.map(({ symbol }) => symbol));
  const chosen = new Set(draft.symbols.filter(symbol => onOffer.has(symbol)));
  const name = draft.name.trim().slice(0, MAX_BASKET_NAME);
  const letters = draft.symbol.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const symbol = letters.slice(0, MAX_BASKET_SYMBOL);

  return {
    name: name || "New basket",
    symbol: symbol.length > 1 ? symbol : "BASKET",
    weighting: draft.weighting,
    symbols: [...chosen].slice(0, MAX_BASKET_STOCKS),
    note: draft.note,
  };
}
