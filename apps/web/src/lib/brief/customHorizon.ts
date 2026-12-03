import { HORIZON_PHRASE, HORIZON_UNITS } from "@/constants/brief";
import type { HorizonUnit } from "@/types/brief";

export const DAYS_PER: Record<HorizonUnit, number> = {
  day: 1,
  week: 7,
  month: 30.4,
  year: 365,
};

const PRESET_PHRASES: string[] = Object.values(HORIZON_PHRASE);

// A horizon the presets don't cover, read from the words as written: "2 weeks" is one, "6 months" and "long term" are not.
export function readCustomHorizon(
  phrase: string
): { amount: number; unit: HorizonUnit } | undefined {
  if (PRESET_PHRASES.includes(phrase.toLowerCase())) return undefined;

  const match = phrase.match(/^(\d+(?:\.\d+)?)\s?(year|yr|month|week|day)s?$/i);
  if (!match) return undefined;

  const word = (match[2] ?? "").toLowerCase();
  const unit =
    word === "yr"
      ? "year"
      : HORIZON_UNITS.find(candidate => candidate === word);
  return unit ? { amount: Number(match[1]), unit } : undefined;
}
