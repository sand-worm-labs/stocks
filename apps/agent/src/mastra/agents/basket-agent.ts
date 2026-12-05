import { z } from "zod";

import type { Config } from "../../config";
import { MAX_BASKET_STOCKS } from "../../constants";
import { pickStocks } from "../../lib/basket-picks";
import { logger } from "../../lib/log";
import { readMarket } from "../../lib/market";
import {
  BASKET_INSTRUCTIONS,
  buildBasketMessage,
} from "../instructions/basket";
import type { ModelChoice } from "../model";
import { askForObject } from "./ask-for-object";

const log = logger("basket");

const answerSchema = z.object({
  name: z.string(),
  symbol: z.string(),
  weighting: z.enum(["equal", "liquidity"]),
  isEveryStock: z.boolean().default(false),
  groups: z.array(z.string()).default([]),
  symbols: z.array(z.string()).default([]),
  without: z.array(z.string()).default([]),
  keepCurrent: z.boolean().default(false),
  mostLiquid: z.number().int().positive().nullish(),
  note: z.string(),
});

// `token` is the person's login to the app, which the stocks on Base are read with
export type BasketRun = ModelChoice & {
  requestId: string;
  token: string;
  request: string;
  current: string[];
};

/// The stocks the agent would put in a basket for what was asked: one question to the model, with no tools, so nothing is saved or spent
export async function draftBasket(
  config: Config,
  run: BasketRun,
  signal: AbortSignal
) {
  const market = await readMarket(config.apiUrl, run.token);
  const answer = await askForObject(
    { config, run, signal },
    {
      name: "basket-designer",
      instructions: BASKET_INSTRUCTIONS,
      prompt: buildBasketMessage(run.request, market, run.current),
      schema: answerSchema,
    }
  );
  const { symbols, wasCapped } = pickStocks(market, answer, run.current);
  log.info("Chose a basket", {
    requestId: run.requestId,
    stocks: symbols.length,
  });

  const capped = wasCapped
    ? ` Kept the ${MAX_BASKET_STOCKS} with the most liquidity.`
    : "";
  return {
    name: answer.name,
    symbol: answer.symbol,
    weighting: answer.weighting,
    symbols,
    note: `${answer.note}${capped}`,
  };
}
