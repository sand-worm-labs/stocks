import { Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";

import { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";
import type { CompanyProfile } from "@/features/market/universe/universe.types";

import { toCompanyProfile } from "./company-profile";
import { StockProfile } from "./stock-profile.entity";

const DAY_MS = 24 * 60 * 60_000;
// A company's sector hardly moves; a stock found not to be listed may be listed by next month
const LISTED_KEPT_MS = 90 * DAY_MS;
const NOT_LISTED_KEPT_MS = 14 * DAY_MS;
// Yahoo refuses a crowd, so profiles are looked up a few at a time
const AT_ONCE = 3;
const PAUSE_MS = 250;

export type ProfileRequest = { ticker: string; name: string };

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

@Injectable()
export class StockProfilesService {
  private readonly logger = new Logger(StockProfilesService.name);
  private filling: Promise<void> | undefined;

  constructor(
    private readonly dataSource: DataSource,
    private readonly yahoo: YahooService
  ) {}

  private get profiles() {
    return this.dataSource.getRepository(StockProfile);
  }

  /// The profile of every stock looked up so far, by ticker
  async listKnown(): Promise<Map<string, CompanyProfile>> {
    const rows = await this.profiles.find();
    return new Map(
      rows.map(row => [
        row.ticker,
        {
          isListed: row.isListed,
          sector: row.sector ?? undefined,
          industry: row.industry ?? undefined,
        },
      ])
    );
  }

  /// Whether a ticker is known to be a company with no listed shares, such as a pre-IPO one. Another company may trade under the same ticker.
  isUnlisted(ticker: string) {
    return this.profiles.existsBy({ ticker, isListed: false });
  }

  /// Looks up the stocks that have no profile yet, or one that has gone out of date, in the background. One run at a time, however often asked.
  fillMissing(stocks: ProfileRequest[]) {
    this.filling ??= this.fill(stocks)
      .catch((error: unknown) => this.logger.error(error))
      .finally(() => {
        this.filling = undefined;
      });
  }

  /// For a test or a script: resolves when the run in progress is done
  waitUntilFilled() {
    return this.filling ?? Promise.resolve();
  }

  private async fill(stocks: ProfileRequest[]) {
    const rows = await this.profiles.find();
    const kept = new Map(rows.map(row => [row.ticker, row]));
    const now = Date.now();
    const due = stocks.filter(({ ticker }) => {
      const row = kept.get(ticker);
      if (!row) return true;
      return (
        now - row.fetchedAt.getTime() >
        (row.isListed ? LISTED_KEPT_MS : NOT_LISTED_KEPT_MS)
      );
    });
    if (!due.length) return;

    this.logger.log(`Looking up the sector of ${due.length} stocks`);
    let done = 0;
    for (let i = 0; i < due.length; i += AT_ONCE) {
      const batch = due.slice(i, i + AT_ONCE);
      const found = await Promise.all(batch.map(stock => this.lookUp(stock)));
      done += found.filter(Boolean).length;
      await wait(PAUSE_MS);
    }
    this.logger.log(`Found a profile for ${done} of ${due.length} stocks`);
  }

  private async lookUp({ ticker, name }: ProfileRequest) {
    const byTicker = toCompanyProfile(
      ticker,
      name,
      await this.yahoo.search(ticker.replace(".", "-"))
    );
    if (!byTicker) return false;
    // Nothing under the token's ticker: the share may be listed under another, so before it is called pre-IPO it is looked for by its name
    const profile = byTicker.isListed
      ? byTicker
      : (toCompanyProfile(ticker, name, await this.yahoo.search(name), true) ??
        byTicker);

    await this.profiles.upsert(
      {
        ticker,
        name,
        sector: profile.sector ?? null,
        industry: profile.industry ?? null,
        isListed: profile.isListed,
        source: "yahoo",
        fetchedAt: new Date(),
      },
      ["ticker"]
    );
    return true;
  }
}
