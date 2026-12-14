import type { InsiderFiling } from "./entities/insider-filing.entity";

export type InsiderSummary = {
  // How many people, and how many dollars
  buyers: number;
  bought: number;
  sellers: number;
  sold: number;
  // The latest report of a purchase, to go and read
  latestBuy?: { owner: string; date: string; url: string };
};

const sumOf = (filings: InsiderFiling[], side: "bought" | "sold") =>
  filings.reduce((sum, filing) => sum + filing[side], 0);

const peopleIn = (filings: InsiderFiling[]) =>
  new Set(filings.map(({ owner }) => owner)).size;

/// What directors and officers did between them
export function summarise(filings: InsiderFiling[]): InsiderSummary {
  const insiders = filings.filter(({ isInsider }) => isInsider);
  const buys = insiders.filter(({ bought }) => bought > 0);
  const sales = insiders.filter(({ sold }) => sold > 0);
  const [latest] = buys.toSorted((first, second) =>
    second.filedOn.localeCompare(first.filedOn)
  );
  return {
    buyers: peopleIn(buys),
    bought: sumOf(buys, "bought"),
    sellers: peopleIn(sales),
    sold: sumOf(sales, "sold"),
    latestBuy: latest && {
      owner: latest.owner,
      date: latest.filedOn,
      url: latest.url,
    },
  };
}
