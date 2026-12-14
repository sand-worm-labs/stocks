import type { Headline } from "@/infrastructure/datasource/datasource.types";

export const BAD_KINDS = [
  "hack",
  "legal",
  "recall",
  "leadership",
  "bad-results",
  "downgrade",
  "layoffs",
] as const;

export const GOOD_KINDS = [
  "good-results",
  "contract",
  "partnership",
  "launch",
  "buyback",
  "upgrade",
] as const;

// "other" is news that is neither: it is kept so that it isn't read again, and never shown
export const HEADLINE_KINDS = [...BAD_KINDS, ...GOOD_KINDS, "other"] as const;

export type HeadlineKind = (typeof HEADLINE_KINDS)[number];

export type ReadHeadline = Headline & {
  kind: HeadlineKind;
  // The source to credit beside it
  provider: string;
};

export type NewsCompany = {
  ticker: string;
  // What headlines call it
  names: string[];
};

// What is saved of a company's news, and the last day it was searched. None means it never has been.
export type CompanyNews = {
  headlines: ReadHeadline[];
  checkedOn?: string;
};
