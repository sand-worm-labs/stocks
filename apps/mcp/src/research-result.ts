import { z } from "zod";

// The parts of the report, as the app names them (apps/api/src/features/research/report-outline.ts); a test fails when they differ
export const SECTION_IDS = [
  "answer",
  "numbers",
  "growth",
  "checks",
  "drawdown",
  "risk",
  "buyable",
  "stocks",
  "sources",
] as const;

// What an agent hands back as research. This is a copy of the app's own schema (apps/api/src/features/research/research-result.ts), so the agent is told
// what shape to build. The app checks the result in full when it arrives, so a difference here can't let a bad one in; a test (see
// research-result.test.ts) fails when the two stop matching, so the agent is never told the wrong shape.
const createTextSchema = (max: number) => z.string().trim().min(1).max(max);

const tone = z.enum(["good", "warn", "bad"]);
const pointsOf = z
  .array(z.object({ label: createTextSchema(30), value: z.number().finite() }))
  .min(2)
  .max(260);

export const researchResultSchema = z.object({
  headline: createTextSchema(200),
  summary: createTextSchema(1200),
  verdict: z.object({ tone, label: createTextSchema(60) }).optional(),
  metrics: z
    .array(
      z.object({
        label: createTextSchema(40),
        value: createTextSchema(40),
        note: createTextSchema(120).optional(),
        help: createTextSchema(500).optional(),
      })
    )
    .max(8),
  charts: z
    .array(
      z.object({
        title: createTextSchema(100),
        kind: z.enum(["growth", "drop"]).optional(),
        format: z.enum(["multiple", "percent", "currency"]).default("multiple"),
        series: z
          .array(z.object({ name: createTextSchema(30), points: pointsOf }))
          .min(1)
          .max(3),
        mark: z
          .object({ label: createTextSchema(40), value: z.number().finite() })
          .optional(),
      })
    )
    .max(3)
    .default([]),
  checks: z
    .array(z.object({ tone, text: createTextSchema(300) }))
    .max(8)
    .default([]),
  holdings: z
    .array(
      z.object({
        symbol: createTextSchema(20),
        weight: z.number().min(0).max(1),
        riskShare: z.number().min(0).max(1),
      })
    )
    .max(12)
    .default([]),
  steps: z
    .array(
      z.object({
        label: createTextSchema(40),
        url: z.string().url().max(500).optional(),
      })
    )
    .max(10)
    .default([]),
  yearRange: z
    .object({ bad: z.number(), typical: z.number(), good: z.number() })
    .optional(),
  tradability: z
    .object({
      stocks: z
        .array(
          z.object({
            symbol: createTextSchema(20),
            liquidity: z.number().min(0),
            impact: z.number().min(0),
          })
        )
        .max(12),
      text: createTextSchema(300),
    })
    .optional(),
  selection: z
    .array(
      z.object({
        symbol: createTextSchema(20),
        name: createTextSchema(60).optional(),
        text: createTextSchema(300),
      })
    )
    .max(12)
    .default([]),
  sources: z
    .array(
      z.object({
        name: createTextSchema(40),
        title: createTextSchema(120),
        url: z.string().url().max(500).optional(),
        note: createTextSchema(80).optional(),
      })
    )
    .max(8)
    .default([]),
  notes: z.array(createTextSchema(300)).max(8).default([]),
  notebook: z.object({
    title: createTextSchema(100),
    url: z.string().url().max(500),
  }),
  // A short, specific name for the strategy that fits the idea, chosen by whoever did the research; replaces the made-up one, never the person's own
  name: createTextSchema(60).optional(),
  // The block of that notebook each part of the report is built from, by the part's id: what a link from that part of the report opens
  blocks: z.record(z.enum(SECTION_IDS), z.string().min(1).max(100)).optional(),
  dataNote: createTextSchema(200).optional(),
  isExample: z.boolean().default(false),
});
