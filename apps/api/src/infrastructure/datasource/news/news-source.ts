import type { Headline } from "@/infrastructure/datasource/datasource.types";

// A place that can be searched for headlines about a company. Each allows only so many requests, so they are used in turn.
export type NewsSource = {
  // What it is credited as beside its headlines, which its terms ask for
  name: string;
  // How many requests may be made of it in a day
  dailyLimit: number;
  isSetUp(): boolean;
  // Recent headlines about a company known by any of these names
  search(names: string[]): Promise<Headline[]>;
};

/// The sources that are searched, the best first
export const NEWS_SOURCES = Symbol("NEWS_SOURCES");

// What makes a headline worth reading: the words of trouble, and the words of news that may be good for a company
export const SEARCH_WORDS = [
  "fraud",
  "indicted",
  "investigation",
  "probe",
  "lawsuit",
  "hacked",
  "breach",
  "recall",
  "layoffs",
  "resigns",
  "downgrade",
  "bankruptcy",
  "launch",
  "unveils",
  "partnership",
  "contract",
  "buyback",
  "upgrade",
  "earnings",
];
