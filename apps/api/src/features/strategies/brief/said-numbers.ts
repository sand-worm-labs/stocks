import type { RuleSpec } from "@/features/strategies/rules/spec";

const SCALES: Record<string, number> = {
  k: 1_000,
  thousand: 1_000,
  grand: 1_000,
  m: 1_000_000,
  million: 1_000_000,
  hundred: 100,
};
const WORDS: Record<string, number> = {
  a: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  ten: 10,
  twenty: 20,
  fifty: 50,
};
const SHARES: Record<string, number> = {
  half: 0.5,
  third: 1 / 3,
  quarter: 0.25,
};

const DIGITS =
  /(\d[\d,]*(?:\.\d+)?)\s?(k|m|thousand|million|grand|hundred)?\b/gi;
const SPELLED = new RegExp(
  String.raw`\b(${Object.keys(WORDS).join("|")})\s+(hundred|thousand|grand|million)\b`,
  "gi"
);

// Every number the words could mean, a percentage as its fraction too
function readNumbers(text: string) {
  const applyScale = (value: number, scale = "") =>
    value * (SCALES[scale.toLowerCase()] ?? 1);
  const written = Array.from(text.matchAll(DIGITS), ([, digits = "", scale]) =>
    applyScale(Number(digits.replace(/,/g, "")), scale)
  );
  const spelled = Array.from(text.matchAll(SPELLED), ([, word = "", scale]) =>
    applyScale(WORDS[word.toLowerCase()] ?? 0, scale)
  );
  const shares = Object.entries(SHARES).flatMap(([word, share]) =>
    new RegExp(String.raw`\b${word}\b`, "i").test(text) ? [share] : []
  );
  const all = [...written, ...spelled];
  return [...all, ...all.map(value => value / 100), ...shares];
}

// The numbers of a rule that a person has to have chosen. A pause or a number of days has a usual value of its own.
function collectChosenNumbers(rule: RuleSpec) {
  const { amount, limit, price, fall } = rule as Partial<
    Record<"amount" | "limit" | "price" | "fall", number>
  >; // each kind of rule has some of these and not others
  return [amount, limit, price, fall].filter(value => value !== undefined);
}

/// Whether the idea said the numbers a rule holds it to. A model that fills one in has chosen for the person.
export function isSaidIn(rule: RuleSpec, brief: string) {
  const said = readNumbers(brief);
  return collectChosenNumbers(rule).every(value =>
    said.some(number => Math.abs(number - value) < 1e-6)
  );
}
