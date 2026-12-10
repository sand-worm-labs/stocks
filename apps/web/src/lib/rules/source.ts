import { getOwnStrategy } from "@/lib/strategies/source";
import type { Portfolio } from "@/types/portfolios";

import { toRule } from "./spec";

export async function getRules(portfolio: Portfolio) {
  const own = await getOwnStrategy(portfolio.id);
  const specs = own?.rules ?? [];

  return {
    rules: specs.map((spec, i) => toRule(spec, i + 1)),
    strategy: own?.summary ?? [],
    assumption: own?.assumption ?? "",
  };
}
