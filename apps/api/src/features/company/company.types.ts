import type { HeadlineKind } from "@/features/news/news.types";

// What a company had reported by one day: the sums a ranking reads, from only what had been filed by then
export type CompanySnapshot = {
  // The day these became public
  filed: string;
  // The last day of the period they cover
  end: string;
  // Gross profit over the last year for each dollar of assets
  quality?: number;
  // Net income over the last 12 months, in dollars
  earnings?: number;
  // How much sales and earnings over the last 12 months grew on the 12 months before
  salesGrowth?: number;
  earningsGrowth?: number;
  // The part of its assets that it owes
  owed?: number;
  // Shares, counted as they are today: a later split is already applied
  shares?: number;
};

// One headline about a company, filed under what it says happened
export type GoodNews = {
  kind: HeadlineKind;
  text: string;
  date: string;
  url: string;
  // The source to credit for it
  via: string;
};

// Something serious or worth knowing about a company. A headline or a filing to go and read, never a verdict on it.
export type Warning = {
  level: "serious" | "notice";
  text: string;
  date: string;
  url: string;
  source: "SEC filing" | "News";
  // For news: what it says happened, and the source to credit for it
  kind?: HeadlineKind;
  via?: string;
};

// What was found, and what could be looked at: nothing found means little when nothing was read
export type Warnings = {
  warnings: Warning[];
  goodNews: GoodNews[];
  isFilingsChecked: boolean;
  isNewsChecked: boolean;
  // The last day the news was searched
  newsCheckedOn?: string;
};
