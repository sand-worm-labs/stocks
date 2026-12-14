import { Inject, Injectable } from "@nestjs/common";
import { z } from "zod";

import { settings } from "@/config/settings";
import {
  MARKET_FETCH,
  NEWSDATA_URL,
} from "@/infrastructure/datasource/datasource.constants";
import type { Headline } from "@/infrastructure/datasource/datasource.types";
import type { NewsSource } from "@/infrastructure/datasource/news/news-source";

const searchSchema = z.object({
  results: z.array(
    z.object({ title: z.string(), link: z.string(), pubDate: z.string() })
  ),
});

/// A second place to search, for when the first has no requests left. Its free plan's headlines are half a day old, and allow a query of no
/// more than 100 characters, so it is asked for the company's name alone.
@Injectable()
export class NewsDataService implements NewsSource {
  readonly name = "NewsData.io";
  readonly dailyLimit = 200;

  constructor(@Inject(MARKET_FETCH) private readonly send: typeof fetch) {}

  isSetUp() {
    return Boolean(settings().newsDataKey);
  }

  async search(names: string[]): Promise<Headline[]> {
    const { newsDataKey } = settings();
    if (!newsDataKey) throw new Error("NEWSDATA_API_KEY is not set");
    const asked = new URLSearchParams({
      qInTitle: `"${names[0]}"`,
      language: "en",
    });
    const response = await this.send(`${NEWSDATA_URL}/latest?${asked}`, {
      headers: { "X-ACCESS-KEY": newsDataKey },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok)
      throw new Error(`NewsData.io answered ${response.status}`);

    const { results } = searchSchema.parse(await response.json());
    return results.map(({ title, link, pubDate }) => ({
      title,
      url: link,
      date: pubDate.slice(0, 10),
    }));
  }
}
