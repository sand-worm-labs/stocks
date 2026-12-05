import { type Market } from "@/features/market/matching/find-stocks";
import {
  buildMarketPack,
  type MarketPack,
} from "@/features/market/matching/market-pack";
import { findNamedItems } from "@/features/strategies/brief/idea-coverage";

// Without this, a stock the idea isn't about reads as one that isn't on Base
const ONLY_THIS_IDEA =
  "These are only the stocks this strategy's idea is about. A stock that isn't here may still be on Base: look in the whole list of stocks before saying it isn't.";

/// What the market on Base holds for an idea: the stocks it is about, found by what they are and not by a list kept by hand
export function packForIdea(brief: string, market: Market): MarketPack {
  const pack = buildMarketPack(findNamedItems(brief), market);
  return { ...pack, notes: [ONLY_THIS_IDEA, ...pack.notes] };
}

// Where the research gets it from: the market as it stands, when it is asked for
