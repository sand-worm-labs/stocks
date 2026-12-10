import { getOwnStrategies } from "@/lib/strategies/source";
import type { Activity } from "@/types/activity";

import { listRecordActivity } from "./own";

export async function getActivity(portfolioId?: string): Promise<Activity[]> {
  const strategies = await getOwnStrategies();
  const all = strategies
    .flatMap(listRecordActivity)
    .sort((first, second) => Date.parse(second.at) - Date.parse(first.at));
  return portfolioId
    ? all.filter(event => event.portfolioId === portfolioId)
    : all;
}
