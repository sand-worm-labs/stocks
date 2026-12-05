import { z } from "zod";

import {
  MAX_BASKET_NAME,
  MAX_BASKET_STOCKS,
  MAX_BASKET_SYMBOL,
  MAX_CUSTOM_WEIGHT,
  MAX_REQUEST_LENGTH,
  VISIBILITIES,
  WEIGHTINGS,
} from "./basket.constants";

const ticker = z.string().trim().min(1).max(16);
const symbolPattern = new RegExp(`^[A-Za-z0-9]{2,${MAX_BASKET_SYMBOL}}$`);

// A basket in full: saving one replaces what was kept
export const basketSchema = z.object({
  name: z.string().trim().min(1).max(MAX_BASKET_NAME),
  symbol: z
    .string()
    .trim()
    .regex(symbolPattern)
    .transform(symbol => symbol.toUpperCase()),
  visibility: z.enum(VISIBILITIES),
  weighting: z.enum(WEIGHTINGS),
  stocks: z
    .array(
      z.object({
        symbol: ticker,
        weight: z.number().positive().max(MAX_CUSTOM_WEIGHT).optional(),
      })
    )
    .min(1)
    .max(MAX_BASKET_STOCKS),
});

// What the person asks the agent for, and what the basket on screen holds, so that it can be changed
export const suggestSchema = z.object({
  request: z.string().trim().min(1).max(MAX_REQUEST_LENGTH),
  model: z.string().trim().max(120).optional(),
  current: z.array(ticker).max(MAX_BASKET_STOCKS).optional(),
});

export type BasketInput = z.infer<typeof basketSchema>;
export type SuggestInput = z.infer<typeof suggestSchema>;
