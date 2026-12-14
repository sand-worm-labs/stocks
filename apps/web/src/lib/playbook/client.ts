import { call } from "@/lib/strategies/client";
import type { StockMeasures } from "@/types/playbook";

// `weighting` is how much each part of the scorecard counts, as the API reads it: "price:2,news:1"
export const readMeasures = (symbols: string[], weighting = "") => {
  const asked = new URLSearchParams({ symbols: symbols.join(",") });
  if (weighting) asked.set("weights", weighting);
  return call<StockMeasures>(`/api/markets/measures?${asked}`, "GET");
};
