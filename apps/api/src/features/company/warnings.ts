import {
  BAD_KINDS,
  GOOD_KINDS,
  type HeadlineKind,
  type ReadHeadline,
} from "@/features/news/news.types";
import type { SecFiling } from "@/infrastructure/datasource/sec/sec.service";

import type { GoodNews, Warning } from "./company.types";

// What a company's filings and its news say has happened. It points at something to read.

type Item = { level: Warning["level"]; text: string; days: number };

// A serious matter is worth knowing for months; a change of officers happens often and is old news in weeks
const SERIOUS_DAYS = 180;
const NOTICE_DAYS = 30;

const serious = (text: string): Item => ({
  level: "serious",
  text,
  days: SERIOUS_DAYS,
});
const notice = (text: string): Item => ({
  level: "notice",
  text,
  days: NOTICE_DAYS,
});

// By the item number an 8-K is filed under
const FILING_ITEMS: Record<string, Item> = {
  "1.03": serious("Filed for bankruptcy"),
  "1.05": serious("Reported a cyber attack"),
  "2.04": serious("A debt may have to be repaid early"),
  "3.01": serious("Was told its shares may be delisted"),
  "4.02": serious("Said earlier financial statements can't be relied on"),
  "2.06": notice("Wrote down the value of its assets"),
  "4.01": notice("Changed its auditor"),
  "5.02": notice("A director or top officer left or was appointed"),
};

// News older than this is left out, and no more than a few of each are said
const NEWS_DAYS = 30;
const MOST_HEADLINES = 3;

const DAY_MS = 24 * 60 * 60_000;
const daysSince = (date: string, now: number) =>
  Math.floor((now - Date.parse(date)) / DAY_MS);

/// The serious and notable things among a company's current reports, each said once, at its latest
export function filingWarnings(filings: SecFiling[], now = Date.now()) {
  const said = new Set<string>();
  return filings.flatMap(({ date, items, url }) =>
    items.flatMap((item): Warning[] => {
      const known = FILING_ITEMS[item];
      if (!known || said.has(item) || daysSince(date, now) > known.days)
        return [];
      said.add(item);
      const { level, text } = known;
      return [{ level, text, date, url, source: "SEC filing" }];
    })
  );
}

// What a company is called in a headline, without the words that only say what kind of company it is
const SUFFIXES =
  /[\s,]+(inc|incorporated|corp|corporation|co|company|ltd|limited|plc|holdings|group|technologies|platforms|class [abc]|common stock)\.?$/i;

// Companies known by a name their listing doesn't carry
const ALSO_KNOWN: Record<string, string[]> = {
  GOOGL: ["Google"],
  GOOG: ["Google"],
  META: ["Facebook"],
};

export function newsNames(ticker: string, companyName: string) {
  let name = companyName.trim();
  while (SUFFIXES.test(name)) name = name.replace(SUFFIXES, "");
  return [...new Set([name, ...(ALSO_KNOWN[ticker] ?? [])])];
}

const toNewsItem = ({ kind, title, url, date, provider }: ReadHeadline) => ({
  kind,
  text: title,
  date,
  url,
  via: provider,
});

const newestFirst = (first: ReadHeadline, second: ReadHeadline) =>
  second.date.localeCompare(first.date);

// The more serious a kind of trouble, the earlier it is listed in BAD_KINDS, so a flood of small news never pushes a large one out
const worstFirst = (first: ReadHeadline, second: ReadHeadline) =>
  rankOf(first.kind) - rankOf(second.kind) || newestFirst(first, second);

const rankOf = (kind: HeadlineKind) =>
  (BAD_KINDS as readonly HeadlineKind[]).indexOf(kind);

const isGood = (kind: HeadlineKind) =>
  (GOOD_KINDS as readonly HeadlineKind[]).includes(kind);

/// What the news has to be wary of, and what in it may be good for the company. Both are headlines to go and read.
export function newsFindings(headlines: ReadHeadline[], now = Date.now()) {
  const recent = headlines.filter(
    ({ date }) => daysSince(date, now) <= NEWS_DAYS
  );
  const warnings = recent
    .filter(({ kind }) => rankOf(kind) >= 0)
    .toSorted(worstFirst)
    .slice(0, MOST_HEADLINES)
    .map((headline): Warning => ({
      ...toNewsItem(headline),
      level: "notice",
      source: "News",
    }));
  const goodNews: GoodNews[] = recent
    .filter(({ kind }) => isGood(kind))
    .toSorted(newestFirst)
    .slice(0, MOST_HEADLINES)
    .map(toNewsItem);
  return { warnings, goodNews };
}
