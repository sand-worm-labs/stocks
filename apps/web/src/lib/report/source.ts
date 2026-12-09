import { ordersMockData, reportMockData } from "@/_mockdata/reports";
import { getOwnStrategy } from "@/lib/strategies/source";

import type { Order, Report } from "@/types/report";

export async function getReport(
  version: Report["version"],
  strategyId?: string
): Promise<Report> {
  const own = strategyId ? await getOwnStrategy(strategyId) : undefined;
  return own?.report ?? reportMockData[version];
}

export async function getOrders(
  version: Report["version"],
  strategyId?: string
): Promise<Order[]> {
  const own = strategyId ? await getOwnStrategy(strategyId) : undefined;
  // Made-up stocks are for the demo strategies only: a real strategy with nothing lined up to buy shows nothing, not someone else's stocks
  if (own) return [...(own.orders ?? [])];
  return [...ordersMockData[version]];
}
