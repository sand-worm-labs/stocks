// How far what a person's idea named is covered by what can be bought on Base, as the API works it out. `headline` and `detail` are its words, so
// the page and an agent say the same thing; both are missing when there is nothing to say.
export type IdeaCoverage = {
  // `unavailable`: the stocks on Base couldn't be read just now, so nothing can be said about what is there
  basis: "named" | "partly" | "fallback" | "open" | "unavailable";
  // What the idea named that has nothing buyable on Base
  couldntMatch: string[];
  // What the idea named that is listed on Base but has no pool to trade in yet
  listedOnly?: string[];
  // What the strategy will actually consider
  tests: { symbol: string; name: string }[];
  // The share of the money that stays in cash because the cap on one stock leaves no room for more stocks
  cashLeft: number;
  headline?: string;
  detail?: string;
};
