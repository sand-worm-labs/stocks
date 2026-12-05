import { BRIEF_THEMES, NOT_AN_EXCLUSION } from "./brief.constants";

import type {
  BriefFields,
  Found,
  Goal,
  Horizon,
  NamedList,
  Span,
} from "./brief.types";

const FLAGS = "gi";

const getSpan = (match: RegExpMatchArray, group = 0): Span => {
  const text = match[group] ?? "";
  const start =
    (match.index ?? 0) + (group === 0 ? 0 : (match[0].indexOf(text) ?? 0));
  return { start, end: start + text.length };
};

const findFirstMatch = (pattern: RegExp, text: string) =>
  text.match(new RegExp(pattern.source, pattern.flags.replace("g", "")));

// "5k" and "5 thousand" are five thousand
function getScaleFactor(scale: string) {
  if (/^(k|thousand)$/i.test(scale)) return 1_000;
  if (/^(m|million)$/i.test(scale)) return 1_000_000;
  return 1;
}

const toNumber = (digits: string, scale = "") =>
  Number(digits.replace(/,/g, "")) * getScaleFactor(scale);

const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;
// A number said as money to put in is never a minus one, nor the tail of another number
const AMOUNT = String.raw`(?<![-−\d.,])(${NUMBER})`;
const PERCENT = String.raw`\d{1,3}\s?(?:%|percent\b|per cent\b)`;
const SIGN = "[−–-]?";
const WORD = String.raw`[\w&\-]+`;
const LIST = String.raw`${WORD}(?:(?:\s*,\s*|\s+(?:and|&|or)\s+)${WORD})*`;
const AVOIDED = String.raw`(?!(?:no|avoid|without|exclude)\b)${WORD}`;
const AVOID_LIST = String.raw`${AVOIDED}(?:(?:\s*,\s*|\s+(?:and|&|or)\s+)${AVOIDED})*`;

const splitList = (list: string) =>
  list
    .split(/\s*(?:,|\band\b|&|\bor\b)\s*/i)
    .map(item => item.trim())
    .filter(Boolean);

function readBudget(text: string): Found<number> | undefined {
  // "500 USDC", "500 dollars" and "500$", which is how many people write it
  const withUnit =
    findFirstMatch(
      new RegExp(
        String.raw`${AMOUNT}\s?(k|m|thousand|million)?\s?(?:(?:usdc|usd|dollars?|bucks)\b|\$)`,
        FLAGS
      ),
      text
    ) ??
    findFirstMatch(
      new RegExp(
        String.raw`\b(?:usdc|usd)\s${AMOUNT}(?:\s?(k|m|thousand|million)\b)?`,
        FLAGS
      ),
      text
    ) ??
    // "put 100k in": a scale says it is money only after words that put money in, as "100k liquidity" is not
    findFirstMatch(
      new RegExp(
        String.raw`\b(?:put|invest|investing|with|grow)\s+${AMOUNT}\s?(k|thousand|million)\b(?!\s*\+|\s+(?:in\s+)?liquidity)`,
        FLAGS
      ),
      text
    );
  if (withUnit)
    return {
      value: toNumber(withUnit[1] ?? "", withUnit[2]),
      span: getSpan(withUnit),
    };

  const stated = findFirstMatch(
    new RegExp(
      String.raw`budget(?:\s+of)?[:\s]+\$?\s?(${NUMBER})\s?(k|m)?`,
      FLAGS
    ),
    text
  );
  if (stated)
    return {
      value: toNumber(stated[1] ?? "", stated[2]),
      span: getSpan(stated),
    };

  const dollars = findFirstMatch(
    new RegExp(
      String.raw`\$\s?(${NUMBER})(?:\s?(k|m)\b)?(?![\dkKmM.,])(?!\s?\+|\s+(?:in\s+)?liquidity)`,
      FLAGS
    ),
    text
  );
  return dollars
    ? { value: toNumber(dollars[1] ?? "", dollars[2]), span: getSpan(dollars) }
    : undefined;
}

const YEARS_PER = {
  year: 1,
  yr: 1,
  month: 1 / 12,
  week: 1 / 52,
  day: 1 / 365,
} as const;

function getHorizon(years: number, upTo?: number): Horizon {
  if (years < 1) return "Under 1 year";
  if (upTo !== undefined || years < 3)
    return years >= 3 ? "3+ years" : "1–3 years";
  return "3+ years";
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  nine: 9,
  ten: 10,
  twelve: 12,
};
const COUNT = String.raw`\d+(?:\.\d+)?|${Object.keys(NUMBER_WORDS).join("|")}`;
const countOf = (word = "") => NUMBER_WORDS[word.toLowerCase()] ?? Number(word);

function readHorizon(text: string): Found<Horizon> | undefined {
  const range = findFirstMatch(
    new RegExp(
      String.raw`(\d+(?:\.\d+)?)\s?(?:to|[−–-])\s?(\d+(?:\.\d+)?)\s?(year|yr|month|week|day)s?\b`,
      FLAGS
    ),
    text
  );
  if (range) {
    const unit =
      YEARS_PER[range[3]?.toLowerCase() as keyof typeof YEARS_PER] ?? 1;
    return {
      value: getHorizon(Number(range[1]) * unit, Number(range[2]) * unit),
      span: getSpan(range),
    };
  }

  const single = findFirstMatch(
    new RegExp(
      String.raw`\b(${COUNT})\s?(\+)?\s?(year|yr|month|week|day)s?\b(?!\s+(?:old|ago))`,
      FLAGS
    ),
    text
  );
  if (single) {
    const unit =
      YEARS_PER[single[3]?.toLowerCase() as keyof typeof YEARS_PER] ?? 1;
    return {
      value: getHorizon(countOf(single[1]) * unit),
      span: getSpan(single),
    };
  }

  const soon = findFirstMatch(
    /\b(?:next|this)\s+(?:week|month|year)\b|\bshort[- ]term\b/gi,
    text
  );
  if (soon) return { value: "Under 1 year", span: getSpan(soon) };

  const long = findFirstMatch(/\blong[- ]term\b/gi, text);
  return long ? { value: "3+ years", span: getSpan(long) } : undefined;
}

// A fall that is a reason to buy, or one stock's own, is not what the person could lose of it all
const NOT_THEIR_LOSS =
  /\b(?:buy\b[^.,;]{0,30}\b(?:when|if|after|on)|(?:a|any|each|one)\s+stock)\b[^.,;]*$/i;

const LOSS_PATTERNS = [
  String.raw`(?:panic|bail|sell|stomach|lose|drops?|falls?|drawdown|loss|down|stop(?:\s+at)?)\D{0,25}?(${SIGN}\s?${PERCENT})`,
  String.raw`(${PERCENT})\s*(?:stop\b(?!-)|drawdown|max(?:imum)?\s+loss)`,
];

function readLoss(text: string): Found<number> | undefined {
  const match = LOSS_PATTERNS.map(pattern =>
    findFirstMatch(new RegExp(pattern, FLAGS), text)
  ).find(found => found !== null && found !== undefined);
  if (!match) return undefined;
  const span = getSpan(match, 1);
  if (NOT_THEIR_LOSS.test(text.slice(0, span.start))) return undefined;
  return { value: Number((match[1] ?? "").replace(/\D/g, "")), span };
}

/// The fall they say they couldn't take ("I'd panic at −20%"), as a fraction. It is about all their money, never one stock.
export function readTolerance(text: string): number | undefined {
  const match = findFirstMatch(
    new RegExp(
      String.raw`(?:panic|stomach)\D{0,25}?${SIGN}\s?(\d{1,3})\s?%`,
      FLAGS
    ),
    text
  );
  return match ? Number(match[1]) / 100 : undefined;
}

const GOALS: { goal: Goal; pattern: RegExp }[] = [
  { goal: "Income", pattern: /\b(income|dividends?|yield|passive)\b/gi },
  {
    goal: "Protect capital",
    pattern:
      /\b(protect(?:ion)?|preserv(?:e|ation)|safe|safety|defensive|conservative)\b/gi,
  },
  {
    goal: "Growth",
    pattern:
      /\b(grow|growth|appreciate|appreciation|compound|profit|returns?|make\s+(?:me\s+)?money)\b/gi,
  },
];

const NEGATED =
  /\b(?:no|not|dont|don't|do not|without|avoid)\s+(?:\w+\s+){0,2}$/i;

function readGoal(text: string): Found<Goal> | undefined {
  const found = GOALS.flatMap(({ goal, pattern }) => {
    const said = Array.from(text.matchAll(pattern)).find(
      match => !NEGATED.test(text.slice(0, match.index))
    );
    return said ? [{ value: goal, span: getSpan(said, 1) }] : [];
  });
  return found.sort((first, second) => first.span.start - second.span.start)[0];
}

const SHARE = String.raw`(\d{1,3})\s?(?:%|percent\b|per cent\b)`;
const ONE_STOCK = "(?:stock|company|position|name)";
const MOST = String.raw`(?:max(?:imum)?|not? more than|at most|cap(?:ped)?(?: at)?|up to)`;

// The ways people say the most one stock may be
const MAX_PER_STOCK_PATTERNS = [
  String.raw`${MOST}\s*${SHARE}\s*(?:in|per|of|on)?\s*(?:any\s+)?(?:one|single|each|a)?\s*${ONE_STOCK}`,
  String.raw`${SHARE}\s*(?:max(?:imum)?|cap)\s*(?:per|in|on|for)?\s*(?:any\s+)?(?:one|single|each|a)?\s*${ONE_STOCK}`,
  String.raw`${MOST}\s*${SHARE}\s*(?:in\s+)?each\b`,
  String.raw`(?:cap|limit)\s+(?:each|every|any|a)\s+(?:single\s+)?${ONE_STOCK}\s+(?:at|to)\s*${SHARE}`,
  String.raw`(?:each|every)\s+${ONE_STOCK}\s+(?:${MOST})\s*${SHARE}`,
];

function readMaxPerStock(text: string): Found<number> | undefined {
  const match = MAX_PER_STOCK_PATTERNS.map(pattern =>
    findFirstMatch(new RegExp(pattern, FLAGS), text)
  ).find(found => found !== null && found !== undefined);
  return match ? { value: Number(match[1]), span: getSpan(match) } : undefined;
}

function readMinLiquidity(text: string) {
  const match = findFirstMatch(
    new RegExp(
      String.raw`\$?\s?(${NUMBER})\s?(k|m)?\s?\+?\s*(?:in\s+)?liquidity`,
      FLAGS
    ),
    text
  );
  return match ? toNumber(match[1] ?? "", match[2]) : undefined;
}

const isExclusion = (items: string[]) =>
  !!items[0] && !NOT_AN_EXCLUSION.includes(items[0].toLowerCase());

const AVOID_WORDS = ["no", "avoid", "without", "exclude"];

function readAvoid(text: string): NamedList {
  const pattern = new RegExp(
    String.raw`\b(?:avoid(?:ing)?|exclud(?:e|ing)|without|(?:do not|don't|dont) (?:want|buy)|not interested in|hate|no)\s+(?:any\s+)?(?:exposure\s+to\s+)?(${AVOID_LIST})`,
    FLAGS
  );
  const named: NamedList = { items: [], hits: [] };

  for (const match of Array.from(text.matchAll(pattern))) {
    const listSpan = getSpan(match, 1);
    const items = splitList(match[1] ?? "").filter(
      item => !AVOID_WORDS.includes(item.toLowerCase())
    );
    if (!isExclusion(items)) continue;

    if (!named.clause) {
      named.clause = { list: listSpan, whole: getSpan(match), items };
    } else {
      for (const item of items) {
        const offset = text.indexOf(item, listSpan.start);
        named.hits.push({
          item,
          span: { start: offset, end: offset + item.length },
        });
      }
    }
    named.items.push(...items);
  }

  return named;
}

function readInclude(text: string, avoid: NamedList): NamedList {
  const explicit = findFirstMatch(
    new RegExp(
      String.raw`\b(?:include|including|focus(?:ed)?\s+on|exposure\s+to)\s+(${LIST})`,
      FLAGS
    ),
    text
  );
  const clause = explicit
    ? {
        list: getSpan(explicit, 1),
        whole: getSpan(explicit),
        items: splitList(explicit[1] ?? ""),
      }
    : undefined;

  const hits = BRIEF_THEMES.flatMap(theme => {
    const match = findFirstMatch(
      new RegExp(String.raw`\b${theme.replace(" ", String.raw`\s`)}\b`, FLAGS),
      text
    );
    if (!match) return [];

    const span = getSpan(match);
    const isAvoided =
      avoid.clause &&
      span.start >= avoid.clause.whole.start &&
      span.end <= avoid.clause.whole.end;
    const isInClause =
      clause &&
      span.start >= clause.whole.start &&
      span.end <= clause.whole.end;
    return isAvoided || isInClause ? [] : [{ item: theme, span }];
  });

  const items = [...(clause?.items ?? []), ...hits.map(({ item }) => item)];
  return {
    items: items.filter(
      (item, i) =>
        items.findIndex(other => other.toLowerCase() === item.toLowerCase()) ===
        i
    ),
    hits,
    clause,
  };
}

export function parseBrief(text: string): BriefFields {
  const avoid = readAvoid(text);

  return {
    goal: readGoal(text),
    horizon: readHorizon(text),
    loss: readLoss(text),
    budget: readBudget(text),
    maxPerStock: readMaxPerStock(text),
    minLiquidity: readMinLiquidity(text),
    askBeforeBuying:
      /\b(?:ask|check|confirm)\b[^.]*\bbefore\b[^.]*\b(?:buy|buying|trad\w+|invest\w*)\b/i.test(
        text
      ),
    avoid,
    include: readInclude(text, avoid),
  };
}
