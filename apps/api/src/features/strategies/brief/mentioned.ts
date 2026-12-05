import { escapeRegExp } from "@/common/utils/regexp";
import type { Market } from "@/features/strategies/design/pipeline.types";

import { NOT_A_COMPANY } from "./brief.constants";

// Words of a company's full name that people leave out when they say it
const SUFFIX =
  /[,.]?\s+(?:inc|corp|corporation|company|co|ltd|plc|holdings?|group|platforms|technologies|class [a-z])\.?$/i;

export const toShortName = (name: string): string =>
  SUFFIX.test(name) ? toShortName(name.replace(SUFFIX, "")) : name;
const hasWord = (text: string, word: string, flags: string) =>
  new RegExp(String.raw`(?<![\w])${escapeRegExp(word)}(?![\w])`, flags).test(
    text
  );

/// The stocks a person names outright, by company ("tesla") or by ticker ("NVDA"). A ticker has to be in capitals, since many are also
/// everyday words.
export function findMentionedStocks(text: string, market: Market) {
  return market.stocks.flatMap(({ symbol, name }) => {
    const company = toShortName(name);
    const isCompanyWord =
      company.length >= 4 && !NOT_A_COMPANY.includes(company.toLowerCase());
    const ticker = symbol.replace(/c$/, "");
    const isMentioned =
      (isCompanyWord && hasWord(text, company, "i")) ||
      (ticker.length >= 2 && hasWord(text, ticker, ""));
    return isMentioned ? [symbol] : [];
  });
}
