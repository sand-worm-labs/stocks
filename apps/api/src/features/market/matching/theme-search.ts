import { findStocks, type Market } from "./find-stocks";

/// The stocks a theme word means: a company by name or ticker, or a kind of company ("fast food"). Part of a word ("McDon") is looked for
/// only when that finds nothing, since inside a word a short theme is nearly anywhere.
export function findThemeStocks(theme: string, market: Market) {
  const found = findStocks(theme, market);
  if (found.length) return found;

  const part = theme.toLowerCase();
  return market.stocks.filter(({ name, sector, industry }) =>
    [name, sector, industry].some(words => words?.toLowerCase().includes(part))
  );
}
