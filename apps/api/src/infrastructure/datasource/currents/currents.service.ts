import { Inject, Injectable } from "@nestjs/common";
import { z } from "zod";

import { settings } from "@/config/settings";
import {
  CURRENTS_URL,
  MARKET_FETCH,
} from "@/infrastructure/datasource/datasource.constants";
import type { Headline } from "@/infrastructure/datasource/datasource.types";
import {
  SEARCH_WORDS,
  type NewsSource,
} from "@/infrastructure/datasource/news/news-source";

// The longest stretch one search may cover on the free key
const SEARCH_DAYS = 7;

const searchSchema = z.object({
  news: z.array(
    z.object({ title: z.string(), url: z.string(), published: z.string() })
  ),
});

const quoted = (words: string[]) => words.map(word => `"${word}"`).join(" OR ");

/// Headlines from the last week, from currentsapi.services. Its terms ask for the source to be credited and linked, and don't cover
/// rewriting or summarising an article, so only the headline and its link are kept.
@Injectable()
export class CurrentsService implements NewsSource {
  readonly name = "Currents";
  // What the free key allows
  readonly dailyLimit = 250;

  constructor(@Inject(MARKET_FETCH) private readonly send: typeof fetch) {}

  isSetUp() {
    return Boolean(settings().currentsKey);
  }

  async search(names: string[]): Promise<Headline[]> {
    const { currentsKey } = settings();
    if (!currentsKey) throw new Error("CURRENTS_API_KEY is not set");
    const since = new Date(Date.now() - SEARCH_DAYS * 24 * 60 * 60_000);
    const asked = new URLSearchParams({
      query: `(${quoted(names)}) AND (${SEARCH_WORDS.join(" OR ")})`,
      language: "en",
      // It takes no milliseconds
      start_date: since.toISOString().replace(/\.\d+Z$/, "Z"),
      page_size: "20",
    });
    const response = await this.send(`${CURRENTS_URL}/search?${asked}`, {
      headers: { Authorization: `Bearer ${currentsKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok)
      throw new Error(`The news search answered ${response.status}`);

    const { news } = searchSchema.parse(await response.json());
    return news.map(({ title, url, published }) => ({
      title,
      url,
      date: published.slice(0, 10),
    }));
  }
}
