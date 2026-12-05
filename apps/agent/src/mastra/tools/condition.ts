import { z } from "zod";

// A condition over prices and indicators, in the shape the API takes (its strategies/language/schema.ts). It is checked here too, so the model
// is told to fix one instead of the API dropping the rule after the model was told it was added.

const reading = z
  .object({
    symbol: z.string().min(1).max(32),
    indicator: z.union([
      z.object({ kind: z.literal("price") }).strict(),
      z
        .object({
          kind: z.enum([
            "sma",
            "ema",
            "sma-return",
            "rsi",
            "return",
            "volatility",
            "drawdown",
            "std-price",
          ]),
          days: z.number().int().min(1).max(1000),
        })
        .strict(),
    ]),
  })
  .strict();

type Reading = z.infer<typeof reading>;

export type Condition =
  | { left: Reading; op: ">" | "<"; right: Reading | { value: number } }
  | { all: Condition[] }
  | { any: Condition[] };

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z
      .object({
        left: reading,
        op: z.enum([">", "<"]),
        right: z.union([reading, z.object({ value: z.number() }).strict()]),
      })
      .strict(),
    z.object({ all: z.array(conditionSchema).min(1) }).strict(),
    z.object({ any: z.array(conditionSchema).min(1) }).strict(),
  ])
);

export function listSymbols(condition: Condition): string[] {
  if ("all" in condition) return condition.all.flatMap(listSymbols);
  if ("any" in condition) return condition.any.flatMap(listSymbols);
  const { left, right } = condition;
  return "symbol" in right ? [left.symbol, right.symbol] : [left.symbol];
}

/** The condition with each ticker written as `spell` writes it */
export function respellSymbols(
  condition: Condition,
  spell: (symbol: string) => string
): Condition {
  const respellPart = (part: Condition) => respellSymbols(part, spell);
  if ("all" in condition) return { all: condition.all.map(respellPart) };
  if ("any" in condition) return { any: condition.any.map(respellPart) };
  const { left, op, right } = condition;
  const respellReading = (one: Reading) => ({
    ...one,
    symbol: spell(one.symbol),
  });
  return {
    left: respellReading(left),
    op,
    right: "symbol" in right ? respellReading(right) : right,
  };
}
