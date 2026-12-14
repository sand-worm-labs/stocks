import type { HeadlineKind } from "./news.types";

// What a headline is about, told by the words in it, for when there is no model to ask. Listed from the most serious, as the first that
// matches is the one it counts as.
const PATTERNS: [HeadlineKind, RegExp][] = [
  [
    "hack",
    /\b(hack(ed|s|ers)?|cyber[- ]?attacks?|(data|security) breach(es)?|ransomware)\b/i,
  ],
  [
    "legal",
    /\b(fraud|indict(ed|s|ment|ments)?|arrest(ed|s)?|criminal|brib(e|ed|ery)|embezzl\w+|scandals?|misconduct|investigat(e|es|ed|ing|ion|ions)|probe[sd]?|subpoena(ed|s)?|raid(ed|s)?|lawsuits?|sues?|sued|antitrust|bankrupt\w*)\b/i,
  ],
  // "I don't recall" is not a recall, so something that can be recalled has to be named too
  [
    "recall",
    /^(?=.*\brecall(s|ed|ing)?\b)(?=.*\b(vehicles?|cars?|trucks?|units?|products?|devices?|batch|safety|defects?|fire)\b)/i,
  ],
  [
    "leadership",
    /\b(ceo|cfo|chief executive|chief financial officer|chair(man|woman)?|founder)\b.*\b(resigns?|steps? down|quits|ousted|fired)\b|\b(resigns?|ousted)\b.*\b(ceo|cfo|chief)\b/i,
  ],
  [
    "bad-results",
    /\b(miss(es|ed)? (estimates|expectations)|cuts? (its )?(forecast|guidance|outlook)|profit warning|falls? short)\b/i,
  ],
  ["downgrade", /\bdowngrad(es?|ed)\b/i],
  [
    "layoffs",
    /\b(layoffs?|lays? off|laying off|job cuts|cuts? [\d,]+ jobs)\b/i,
  ],
  [
    "good-results",
    /\b((beats?|tops?) (estimates|expectations)|record (revenue|sales|profit|quarter)|raises? (its )?(forecast|guidance|outlook))\b/i,
  ],
  [
    "contract",
    /\b(wins?|won|awarded|secures?|lands?)\b.*\b(contract|order|deal)\b/i,
  ],
  [
    "partnership",
    /\b(partners? with|partnership|teams? up|collaborat(es|ion) with)\b/i,
  ],
  ["buyback", /\b(buyback|buy back|share repurchase)\b/i],
  ["upgrade", /\b(upgraded to|upgrades? .*\b(buy|rating|price target))\b/i],
  ["launch", /\b(launch(es|ed)?|unveils?|introduces?|rolls? out|debuts?)\b/i],
];

export function kindByWords(title: string): HeadlineKind {
  const found = PATTERNS.find(([, pattern]) => pattern.test(title));
  return found ? found[0] : "other";
}
