import { isSameCompany } from "@/features/market/profiles/company-profile";
import type { StockProfilesService } from "@/features/market/profiles/stock-profiles.service";
import type { SecService } from "@/infrastructure/datasource/sec/sec.service";

export type Filer = { ticker: string; name?: string };

/// The SEC's number for the company behind a ticker. A ticker is not a company: a pre-IPO token's may be some other company's there, so one
/// known to be unlisted, or filed under another name, has none.
export async function findFiler(
  { ticker, name }: Filer,
  sec: SecService,
  profiles: StockProfilesService
) {
  if (await profiles.isUnlisted(ticker)) return undefined;
  const found = await sec.findCompany(ticker);
  if (!found) return undefined;
  if (name && !isSameCompany(name, found.name, ticker)) return undefined;
  return found.cik;
}
