import { z } from "zod";

import { MAX_BASKET_SYMBOL } from "@/features/baskets/basket.constants";

import {
  DEPOSIT_CEILING_USDC,
  INVEST_ACTION,
  MIN_INVEST_USDC,
} from "./invest.constants";

const wallet = z.string().regex(/^0x[a-fA-F0-9]{40}$/);
const hash = z.string().regex(/^0x[a-fA-F0-9]{64}$/);
const symbolPattern = new RegExp(`^[A-Za-z0-9]{2,${MAX_BASKET_SYMBOL}}$`);
const fundSymbol = z
  .string()
  .trim()
  .regex(symbolPattern)
  .transform(symbol => symbol.toUpperCase());

export const investSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal(INVEST_ACTION.invest),
    wallet,
    amount: z.number().min(MIN_INVEST_USDC).max(DEPOSIT_CEILING_USDC),
  }),
  z.object({ action: z.literal(INVEST_ACTION.claim), wallet }),
  z.object({
    action: z.literal(INVEST_ACTION.approve),
    wallet,
    amount: z.number().min(0).max(DEPOSIT_CEILING_USDC),
  }),
  z.object({ action: z.literal(INVEST_ACTION.cancel), wallet }),
  // `share` is the part of what they hold, all of it when left out
  z.object({
    action: z.literal(INVEST_ACTION.leave),
    wallet,
    share: z.number().gt(0).max(1).default(1),
  }),
]);

export const deployBasketSchema = z.object({ wallet });
export const confirmBasketSchema = z.object({ wallet, hash });
export const planFundSchema = z.object({
  wallet,
  strategyId: z.string().min(1).max(100),
  symbol: fundSymbol,
});
export const publishFundSchema = planFundSchema.extend({ hash });
export const planVaultSchema = planFundSchema.omit({ symbol: true });
export const createVaultSchema = planVaultSchema.extend({ hash });

export type InvestRequest = z.infer<typeof investSchema>;
export type PlanFundRequest = z.infer<typeof planFundSchema>;
export type PublishFundRequest = z.infer<typeof publishFundSchema>;
export type PlanVaultRequest = z.infer<typeof planVaultSchema>;
export type CreateVaultRequest = z.infer<typeof createVaultSchema>;
