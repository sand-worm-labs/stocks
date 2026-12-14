import { DataSource } from "typeorm";

import { CompanyEvent } from "@/features/news/entities/company-event.entity";
import { NewsCheck } from "@/features/news/entities/news-check.entity";
import { NewsHeadline } from "@/features/news/entities/news-headline.entity";
import { NewsService } from "@/features/news/news.service";
import type { NewsSource } from "@/infrastructure/datasource/news/news-source";
import type { NewsroomService } from "@/infrastructure/datasource/newsroom/newsroom.service";
import { dataSourceOptions } from "@/infrastructure/database/data-source";

import { ownDatabase } from "../../support/own-database";

const ACME = { ticker: "ACME", names: ["Acme"] };
const today = new Date().toISOString().slice(0, 10);

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("the news that is kept", () => {
  let dataSource: DataSource;
  const before = { ...process.env };

  beforeAll(async () => {
    dataSource = await new DataSource({
      ...dataSourceOptions,
      url: await ownDatabase(url!, "stocks_news_test"),
    }).initialize();
  });
  afterAll(async () => {
    process.env = before;
    await dataSource.destroy();
  });
  beforeEach(async () => {
    delete process.env.OPENROUTER_API_KEY;
    await dataSource.getRepository(NewsHeadline).clear();
    await dataSource.getRepository(NewsCheck).clear();
    await dataSource.getRepository(CompanyEvent).clear();
  });

  // A source that answers with one headline, or refuses
  function source(name: string, { isDown = false, dailyLimit = 100 } = {}) {
    const asked: string[][] = [];
    const found: NewsSource = {
      name,
      dailyLimit,
      isSetUp: () => true,
      search: async names => {
        asked.push(names);
        if (isDown) throw new Error("out of requests");
        return [
          {
            title: "Acme is hacked",
            url: `https://${name}.example/hack`,
            date: today,
          },
          {
            title: "A passing mention",
            url: `https://${name}.example/other`,
            date: today,
          },
        ];
      },
    };
    return { found, asked };
  }

  const newsroom = {
    read: async () => [
      {
        title: "Acme unveils a phone",
        url: "https://acme.example/phone",
        date: today,
      },
    ],
  } as unknown as NewsroomService;

  const serviceWith = (...sources: NewsSource[]) =>
    new NewsService(dataSource, sources, newsroom, fetch);

  it("keeps what is found, noting what kind of news it was", async () => {
    const first = source("First");

    const news = await serviceWith(first.found).read(ACME);

    expect(news.checkedOn).toBe(today);
    expect(
      news.headlines.map(({ kind, provider }) => [kind, provider])
    ).toEqual(
      expect.arrayContaining([
        ["hack", "First"],
        ["launch", "Company newsroom"],
      ])
    );
    expect(news.headlines).toHaveLength(2);
    const events = await dataSource.getRepository(CompanyEvent).find();
    expect(events.map(({ kind }) => kind).sort()).toEqual(["hack", "launch"]);
  });

  it("answers from what is saved for hours, without asking again", async () => {
    const first = source("First");
    const service = serviceWith(first.found);

    await service.read(ACME);
    const again = await service.read(ACME);

    expect(first.asked).toHaveLength(1);
    expect(again.headlines).toHaveLength(2);
  });

  it("goes to the next source when one refuses or has spent the day's requests", async () => {
    const down = source("Down", { isDown: true });
    const spent = source("Spent", { dailyLimit: 0 });
    const last = source("Last");

    const news = await serviceWith(down.found, spent.found, last.found).read(
      ACME
    );

    expect(down.asked).toHaveLength(1);
    expect(spent.asked).toHaveLength(0);
    expect(news.headlines.map(({ provider }) => provider)).toContain("Last");
  });

  it("doesn't say it was checked when every source refuses", async () => {
    const down = source("Down", { isDown: true });
    const service = serviceWith(down.found);

    const news = await service.read(ACME);
    await service.read(ACME);

    expect(news.checkedOn).toBeUndefined();
    // Left alone for a while after failing
    expect(down.asked).toHaveLength(1);
  });

  it("drops a headline after a month but keeps the note that it happened", async () => {
    const headlines = dataSource.getRepository(NewsHeadline);
    await headlines.insert({
      ticker: "ACME",
      url: "https://old.example",
      title: "Acme is sued",
      provider: "First",
      publishedOn: "2020-01-01",
      kind: "legal",
    });
    await dataSource
      .getRepository(CompanyEvent)
      .insert({ ticker: "ACME", kind: "legal", happenedOn: "2020-01-01" });

    await serviceWith(source("First").found).read(ACME);

    const kept = await headlines.findBy({ url: "https://old.example" });
    expect(kept).toEqual([]);
    const noted = await dataSource
      .getRepository(CompanyEvent)
      .countBy({ happenedOn: "2020-01-01" });
    expect(noted).toBe(1);
  });
});
