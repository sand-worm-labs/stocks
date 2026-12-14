import { Inject, Injectable } from "@nestjs/common";
import { z } from "zod";

import {
  GDELT_URL,
  MARKET_FETCH,
} from "@/infrastructure/datasource/datasource.constants";
import type { Headline } from "@/infrastructure/datasource/datasource.types";
import type { NewsSource } from "@/infrastructure/datasource/news/news-source";

// It asks for no more than one request every five seconds
const SPACING_MS = 5_000;

const searchSchema = z.object({
  articles: z
    .array(
      z.object({ title: z.string(), url: z.string(), seendate: z.string() })
    )
    .default([]),
});

// Unreferenced, so a server stopping isn't held up by a request's turn
const wait = (ms: number) =>
  new Promise(resolve => setTimeout(resolve, ms).unref());

// It writes a day as 20261210T120000Z
const toDay = (seen: string) =>
  `${seen.slice(0, 4)}-${seen.slice(4, 6)}-${seen.slice(6, 8)}`;

/// The GDELT Project's index of the world's news. Free with no key and allowed in commercial use when it is cited, but it often turns requests
/// away, so it is the last one asked.
@Injectable()
export class GdeltService implements NewsSource {
  readonly name = "GDELT";
  // It sets none for the day; this only keeps us from leaning on it
  readonly dailyLimit = 500;

  private queue: Promise<unknown> = Promise.resolve();

  constructor(@Inject(MARKET_FETCH) private readonly send: typeof fetch) {}

  isSetUp() {
    return true;
  }

  // Requests take their turn, spaced as it asks
  search(names: string[]): Promise<Headline[]> {
    const answered = this.queue.then(() => this.request(names));
    this.queue = answered.catch(() => {}).then(() => wait(SPACING_MS));
    return answered;
  }

  private async request(names: string[]): Promise<Headline[]> {
    const quoted = names.map(name => `"${name}"`).join(" OR ");
    const named = names.length > 1 ? `(${quoted})` : quoted;
    const asked = new URLSearchParams({
      query: `${named} sourcelang:english`,
      mode: "artlist",
      format: "json",
      maxrecords: "30",
      timespan: "7d",
    });
    const response = await this.send(`${GDELT_URL}?${asked}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`GDELT answered ${response.status}`);

    const { articles } = searchSchema.parse(await response.json());
    return articles.map(({ title, url, seendate }) => ({
      title,
      url,
      date: toDay(seendate),
    }));
  }
}
