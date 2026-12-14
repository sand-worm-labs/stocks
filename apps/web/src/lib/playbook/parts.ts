import type { ScorePart, ScoreWeights } from "@/types/playbook";

// The parts of the scorecard, in the words this app says them in

export const PARTS: { part: ScorePart; label: string; means: string }[] = [
  {
    part: "price",
    label: "Price",
    means:
      "How the share has done over 12 months, where it stands against its 200-day average and how much it swings",
  },
  {
    part: "business",
    label: "Business",
    means:
      "Profit for its size, how fast sales and earnings grew and how little it owes, from its filings",
  },
  {
    part: "value",
    label: "Value",
    means: "What it earns for each dollar of its price",
  },
  {
    part: "insiders",
    label: "Insiders",
    means: "Whether those who run it bought shares with their own money",
  },
  {
    part: "news",
    label: "News",
    means:
      "Good against bad headlines this month. Nothing shows yet that counting it helps.",
  },
];

export const writeWeights = (weights: Partial<ScoreWeights>) =>
  Object.entries(weights)
    .map(([part, weight]) => `${part}:${weight}`)
    .join(",");
