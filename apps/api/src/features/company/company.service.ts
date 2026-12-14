import { Injectable, Logger } from "@nestjs/common";

import { StockProfilesService } from "@/features/market/profiles/stock-profiles.service";
import { NewsService } from "@/features/news/news.service";
import { RememberedCache } from "@/infrastructure/datasource/cache/ttl-cache";
import { SecService } from "@/infrastructure/datasource/sec/sec.service";
import { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";

import { toSnapshots } from "./accounts";
import { findFiler } from "./find-filer";
import type { CompanySnapshot, Warnings } from "./company.types";
import { filingWarnings, newsFindings, newsNames } from "./warnings";

// Accounts change a few times a year
const ACCOUNTS_KEPT_MS = 12 * 60 * 60_000;
// News searched longer ago than this is too old to say it was checked
const CHECKED_DAYS = 2;

const isRecent = (day?: string) =>
  day !== undefined &&
  Date.now() - Date.parse(day) < CHECKED_DAYS * 24 * 60 * 60_000;

/// What is known of the company behind a share: its filed accounts, and what has happened to it lately. Whatever can't be read is left out
/// and said to be unread, so a source being down never looks like good news.
@Injectable()
export class CompanyService {
  private readonly logger = new Logger(CompanyService.name);
  // A company's filed figures run to megabytes, so what is kept is the few sums worked out of them
  private readonly accounts = new RememberedCache<CompanySnapshot[]>(
    ACCOUNTS_KEPT_MS,
    filer => this.loadAccounts(filer)
  );

  constructor(
    private readonly sec: SecService,
    private readonly news: NewsService,
    private readonly yahoo: YahooService,
    private readonly profiles: StockProfilesService
  ) {}

  /// What the company had reported, oldest first. None when the SEC has no accounts for it, or can't be asked.
  async readAccounts(
    ticker: string,
    name?: string
  ): Promise<CompanySnapshot[]> {
    if (!this.sec.isSetUp()) return [];
    try {
      const cik = await findFiler({ ticker, name }, this.sec, this.profiles);
      if (!cik) return [];
      return await this.accounts.get(`${cik} ${ticker}`);
    } catch (error) {
      this.logger.warn(`No accounts for ${ticker}: ${String(error)}`);
      return [];
    }
  }

  // Both numbers a company goes by: the SEC's for its figures, and its ticker for how its shares have split since
  private async loadAccounts(filer: string) {
    const [cik, ticker] = filer.split(" ");
    const [facts, splits] = await Promise.all([
      this.sec.getFacts(Number(cik)),
      this.yahoo.getSplits(ticker!),
    ]);
    return toSnapshots(facts, splits);
  }

  async readWarnings(ticker: string, companyName: string): Promise<Warnings> {
    const [filed, reported] = await Promise.all([
      this.readFiled(ticker, companyName),
      this.readNews(ticker, companyName),
    ]);
    const { warnings = [], goodNews = [], checkedOn } = reported ?? {};
    return {
      warnings: [...(filed ?? []), ...warnings],
      goodNews,
      isFilingsChecked: filed !== undefined,
      isNewsChecked: isRecent(checkedOn),
      newsCheckedOn: checkedOn,
    };
  }

  // Undefined when the filings weren't read, which is not the same as reading them and finding nothing
  private async readFiled(ticker: string, name: string) {
    if (!this.sec.isSetUp()) return undefined;
    try {
      const cik = await findFiler({ ticker, name }, this.sec, this.profiles);
      if (!cik) return undefined;
      const filings = await this.sec.getFilings(cik);
      return filingWarnings(filings);
    } catch (error) {
      this.logger.warn(`No filings for ${ticker}: ${String(error)}`);
      return undefined;
    }
  }

  private async readNews(ticker: string, companyName: string) {
    try {
      const names = newsNames(ticker, companyName);
      const { headlines, checkedOn } = await this.news.read({ ticker, names });
      return { ...newsFindings(headlines), checkedOn };
    } catch (error) {
      this.logger.warn(`No news for ${ticker}: ${String(error)}`);
      return undefined;
    }
  }
}
