import { createSandwormProducer } from "@/features/research/sandworm/template-producer";
import type { Producer } from "@/features/strategies/lifecycle/strategy-lifecycle";
import type { Stock } from "@/features/market/types/market.types";

import type { GetDailyPrices } from "./prices";
import type { ScoreStocks } from "./scorecard-snapshot";
import type { ReadAccounts } from "@/features/playbook/read-shares";
import { settings } from "@/config/settings";

type Sources = {
  market: () => Promise<Stock[]>;
  getPrices: GetDailyPrices;
  // By the share's ticker
  readAccounts: ReadAccounts;
  score: ScoreStocks;
};

// Who runs a backtest, chosen by `RESEARCH_PRODUCER`. Web research is not here: that is apps/agent's, in the chat.
//   "template"  A fixed backtest and risk notebook built and run on Sandworm, with no model. The default whenever `SANDWORM_API_URL` is set.
//   "agent"     an agent from outside (Claude) is waited on: it reads the request from the Stocks MCP, builds a notebook on Sandworm, and submits
//   "standin"   the stand-in: a timed run with a template report, for working on the app with nothing connected. The default without Sandworm.
export function getProducer({
  market,
  getPrices,
  readAccounts,
  score,
}: Sources): Producer | undefined {
  const { researchProducer, sandworm } = settings();
  if (researchProducer === "agent") return { runner: "agent" };

  const baseUrl = sandworm.apiUrl;
  if (researchProducer === "standin" || !baseUrl) return undefined;
  return createSandwormProducer({
    baseUrl,
    market,
    getPrices,
    readAccounts,
    score,
  });
}
