import { Inject, Injectable, Logger } from "@nestjs/common";
import { DataSource, LessThan, MoreThanOrEqual } from "typeorm";

import { settings } from "@/config/settings";
import { MARKET_FETCH } from "@/infrastructure/datasource/datasource.constants";
import type { Headline } from "@/infrastructure/datasource/datasource.types";
import {
  NEWS_SOURCES,
  type NewsSource,
} from "@/infrastructure/datasource/news/news-source";
import { NewsroomService } from "@/infrastructure/datasource/newsroom/newsroom.service";

import { naming, oldestKeptDay, unseen } from "./choose-headlines";
import { CompanyEvent } from "./entities/company-event.entity";
import { NewsCheck } from "./entities/news-check.entity";
import { NewsHeadline } from "./entities/news-headline.entity";
import type { CompanyNews, HeadlineKind, NewsCompany } from "./news.types";
import { kindsByModel } from "./read-with-model";
import { kindByWords } from "./read-with-words";

const HOUR_MS = 60 * 60_000;
// The free allowances are small and shared, so one company is searched no more often than this
const FRESH_MS = 6 * HOUR_MS;
// How long to leave it after every source has failed
const RETRY_MS = HOUR_MS / 2;
// How long someone asking about a company for the first time is kept waiting
const FIRST_WAIT_MS = 12_000;
// The most one reading is asked to file
const MOST_READ = 30;
// The provider name a company's own announcements are credited to
const OWN = "Company newsroom";

const startOfDay = (now: number) =>
  new Date(new Date(now).setUTCHours(0, 0, 0, 0));

const wait = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms).unref());

/// News about companies, searched when someone asks and saved for everyone who asks after. A saved answer is given at once and refreshed
/// behind it, so the free allowances last: a company is only searched while someone is looking, and at most every few hours.
@Injectable()
export class NewsService {
  private readonly logger = new Logger(NewsService.name);
  private readonly refreshing = new Map<string, Promise<void>>();

  constructor(
    private readonly dataSource: DataSource,
    @Inject(NEWS_SOURCES) private readonly sources: NewsSource[],
    private readonly newsroom: NewsroomService,
    @Inject(MARKET_FETCH) private readonly send: typeof fetch
  ) {}

  async read(company: NewsCompany): Promise<CompanyNews> {
    const { ticker } = company;
    const isDue = await this.isDue(ticker);
    if (isDue) await this.startRefresh(company);
    return this.saved(ticker);
  }

  /// For a test to know the work behind an answer is done
  async waitUntilRefreshed() {
    await Promise.all(this.refreshing.values());
  }

  private async isDue(ticker: string) {
    const last = await this.dataSource.getRepository(NewsCheck).findOne({
      where: { ticker },
      order: { checkedAt: "DESC", id: "DESC" },
    });
    if (!last) return true;
    const keptMs = last.isAnswered ? FRESH_MS : RETRY_MS;
    return Date.now() - last.checkedAt.getTime() >= keptMs;
  }

  // Waited for only when there is nothing saved to show in the meantime
  private async startRefresh(company: NewsCompany) {
    const { ticker } = company;
    const hasSaved = await this.lastAnswered(ticker);
    let running = this.refreshing.get(ticker);
    if (!running) {
      running = this.refresh(company)
        .catch(error => {
          this.logger.warn(`No news for ${ticker}: ${String(error)}`);
        })
        .finally(() => this.refreshing.delete(ticker));
      this.refreshing.set(ticker, running);
    }
    if (!hasSaved) await Promise.race([running, wait(FIRST_WAIT_MS)]);
  }

  private async refresh(company: NewsCompany) {
    await this.forgetOld();
    const [announced, reported] = await Promise.all([
      this.readAnnounced(company.ticker),
      this.search(company),
    ]);
    await this.keep(company, announced, OWN);
    if (!reported) return;
    const { headlines, provider } = reported;
    await this.keep(company, headlines, provider);
    // Noted only once its headlines are saved, so nobody is told the news was checked before it can be seen
    await this.note(company.ticker, provider, true);
  }

  // A newsroom that can't be read is only that much less news
  private async readAnnounced(ticker: string) {
    try {
      return await this.newsroom.read(ticker);
    } catch (error) {
      this.logger.warn(String(error));
      return [];
    }
  }

  // The first source that has requests left and answers
  private async search({ ticker, names }: NewsCompany) {
    for (const source of this.sources) {
      if (!source.isSetUp() || (await this.isSpent(source))) continue;
      try {
        const found = await source.search(names);
        return { headlines: naming(found, names), provider: source.name };
      } catch (error) {
        this.logger.warn(`${source.name}, ${ticker}: ${String(error)}`);
        await this.note(ticker, source.name, false);
      }
    }
    return undefined;
  }

  private async isSpent({ name, dailyLimit }: NewsSource) {
    const made = await this.dataSource.getRepository(NewsCheck).countBy({
      provider: name,
      checkedAt: MoreThanOrEqual(startOfDay(Date.now())),
    });
    return made >= dailyLimit;
  }

  private note(ticker: string, provider: string, isAnswered: boolean) {
    return this.dataSource
      .getRepository(NewsCheck)
      .insert({ ticker, provider, isAnswered, checkedAt: new Date() });
  }

  // Only what hasn't been kept before is read, so each headline is paid for once
  private async keep(
    { ticker, names }: NewsCompany,
    found: Headline[],
    provider: string
  ) {
    const headlines = this.dataSource.getRepository(NewsHeadline);
    const held = await headlines.findBy({ ticker });
    const fresh = unseen(found, held, Date.now()).slice(0, MOST_READ);
    if (!fresh.length) return;

    const titles = fresh.map(({ title }) => title);
    const kinds = await this.kindsOf(names[0]!, titles);
    const rows = fresh.map(({ title, url, date }, i) => ({
      ticker,
      url,
      title,
      provider,
      publishedOn: date,
      kind: kinds[i]!,
    }));
    await headlines.upsert(rows, ["ticker", "url"]);

    const events = rows
      .filter(({ kind }) => kind !== "other")
      .map(({ kind, publishedOn }) => ({
        ticker,
        kind,
        happenedOn: publishedOn,
      }));
    if (!events.length) return;
    await this.dataSource
      .getRepository(CompanyEvent)
      .createQueryBuilder()
      .insert()
      .values(events)
      .orIgnore()
      .execute();
  }

  private async kindsOf(
    company: string,
    titles: string[]
  ): Promise<HeadlineKind[]> {
    const { key, model } = settings().headlines;
    if (!key) return titles.map(kindByWords);
    try {
      return await kindsByModel(company, titles, { key, model }, this.send);
    } catch (error) {
      this.logger.warn(`Headlines read by words: ${String(error)}`);
      return titles.map(kindByWords);
    }
  }

  // Sources don't give us the right to keep their headlines for long
  private async forgetOld() {
    const oldest = oldestKeptDay(Date.now());
    await this.dataSource
      .getRepository(NewsHeadline)
      .delete({ publishedOn: LessThan(oldest) });
    // Only today's are counted and only the latest per company is read
    await this.dataSource
      .getRepository(NewsCheck)
      .delete({ checkedAt: LessThan(new Date(Date.now() - 7 * 24 * HOUR_MS)) });
  }

  private async lastAnswered(ticker: string) {
    const last = await this.dataSource.getRepository(NewsCheck).findOne({
      where: { ticker, isAnswered: true },
      order: { checkedAt: "DESC" },
    });
    return last?.checkedAt;
  }

  private async saved(ticker: string): Promise<CompanyNews> {
    const [rows, checkedAt] = await Promise.all([
      this.dataSource.getRepository(NewsHeadline).find({
        where: {
          ticker,
          publishedOn: MoreThanOrEqual(oldestKeptDay(Date.now())),
        },
        order: { publishedOn: "DESC" },
      }),
      this.lastAnswered(ticker),
    ]);
    const headlines = rows.map(
      ({ title, url, publishedOn, kind, provider }) => ({
        title,
        url,
        date: publishedOn,
        kind,
        provider,
      })
    );
    return { headlines, checkedOn: checkedAt?.toISOString().slice(0, 10) };
  }
}
