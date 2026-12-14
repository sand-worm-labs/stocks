import { Injectable, Logger } from "@nestjs/common";
import { DataSource, In, MoreThanOrEqual } from "typeorm";

import { StockProfilesService } from "@/features/market/profiles/stock-profiles.service";
import {
  SecService,
  type SecDealing,
} from "@/infrastructure/datasource/sec/sec.service";

import { InsiderFiling } from "./entities/insider-filing.entity";
import { findFiler, type Filer } from "./find-filer";
import { summarise, type InsiderSummary } from "./insiders";
import { readDealing } from "./ownership";

// How far back dealings are looked at
export const INSIDER_DAYS = 90;
// A large company files dozens in that time. Past this the oldest are left out.
const MOST_FILINGS = 40;
// How long whoever starts a company's filings being read is kept waiting for them. Others are answered at once.
const FIRST_WAIT_MS = 4_000;

const DAY_MS = 24 * 60 * 60_000;

const wait = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms).unref());

/// Whether the people who run a company have been buying or selling its shares, from what they had to report to the SEC
@Injectable()
export class InsidersService {
  private readonly logger = new Logger(InsidersService.name);
  private readonly reading = new Map<string, Promise<void>>();

  constructor(
    private readonly dataSource: DataSource,
    private readonly sec: SecService,
    private readonly profiles: StockProfilesService
  ) {}

  /// Undefined when it can't be told: the SEC isn't set up, the company doesn't file there, or its filings are still being read
  async read(
    ticker: string,
    name?: string
  ): Promise<InsiderSummary | undefined> {
    if (!this.sec.isSetUp()) return undefined;
    try {
      return await this.readListed({ ticker, name });
    } catch (error) {
      this.logger.warn(`No dealings for ${ticker}: ${String(error)}`);
      return undefined;
    }
  }

  private async readListed(filer: Filer) {
    const { ticker } = filer;
    const cik = await findFiler(filer, this.sec, this.profiles);
    if (!cik) return undefined;
    const since = new Date(Date.now() - INSIDER_DAYS * DAY_MS)
      .toISOString()
      .slice(0, 10);
    const listed = await this.sec.getDealings(cik, since);
    const wanted = listed.slice(0, MOST_FILINGS);

    const unread = await this.findUnread(wanted);
    if (unread.length) await this.startReading(ticker, unread);
    // Part of the picture could say the opposite of the whole, so nothing is said until all of it is read
    const stillUnread = await this.findUnread(wanted);
    if (stillUnread.length) return undefined;

    const kept = await this.dataSource.getRepository(InsiderFiling).findBy({
      ticker,
      filedOn: MoreThanOrEqual(since),
    });
    return summarise(kept);
  }

  private async findUnread(listed: SecDealing[]) {
    if (!listed.length) return [];
    const accessions = listed.map(({ accession }) => accession);
    const kept = await this.dataSource
      .getRepository(InsiderFiling)
      .findBy({ accession: In(accessions) });
    const read = new Set(kept.map(({ accession }) => accession));
    return listed.filter(({ accession }) => !read.has(accession));
  }

  private async startReading(ticker: string, unread: SecDealing[]) {
    if (this.reading.has(ticker)) return;
    const running = this.readFilings(ticker, unread)
      .catch(error => {
        this.logger.warn(`Dealings of ${ticker}: ${String(error)}`);
      })
      .finally(() => this.reading.delete(ticker));
    this.reading.set(ticker, running);
    await Promise.race([running, wait(FIRST_WAIT_MS)]);
  }

  // One at a time and saved as each is read, so work done isn't lost if a later one fails
  private async readFilings(ticker: string, unread: SecDealing[]) {
    for (const { accession, date, url } of unread) {
      const xml = await this.sec.getDocument(url);
      await this.dataSource
        .getRepository(InsiderFiling)
        .upsert(
          { accession, ticker, filedOn: date, url, ...readDealing(xml) },
          ["accession"]
        );
    }
  }
}
