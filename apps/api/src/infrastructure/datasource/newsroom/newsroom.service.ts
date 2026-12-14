import { Inject, Injectable } from "@nestjs/common";

import { MARKET_FETCH } from "@/infrastructure/datasource/datasource.constants";
import type { Headline } from "@/infrastructure/datasource/datasource.types";
import { readFeed } from "./feed";

// The companies that publish their own announcements as a feed. Each address was checked to answer with one.
const FEEDS: Record<string, string> = {
  AAPL: "https://www.apple.com/newsroom/rss-feed.rss",
  AMD: "https://ir.amd.com/news-events/press-releases/rss",
  AMZN: "https://www.aboutamazon.com/news/rss",
  GOOG: "https://blog.google/rss/",
  GOOGL: "https://blog.google/rss/",
  META: "https://about.fb.com/news/feed/",
  MSFT: "https://news.microsoft.com/source/feed/",
  NVDA: "https://nvidianews.nvidia.com/releases.xml",
  PYPL: "https://newsroom.paypal-corp.com/news?pagetemplate=rss",
};

/// What a company has announced itself, from its own newsroom: launches and partnerships straight from the source, with no limit on asking
@Injectable()
export class NewsroomService {
  constructor(@Inject(MARKET_FETCH) private readonly send: typeof fetch) {}

  has(ticker: string) {
    return ticker in FEEDS;
  }

  async read(ticker: string): Promise<Headline[]> {
    const url = FEEDS[ticker];
    if (!url) return [];
    const response = await this.send(url, {
      headers: { "User-Agent": "Sandworm Stocks news reader" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok)
      throw new Error(`The newsroom of ${ticker} answered ${response.status}`);
    return readFeed(await response.text());
  }
}
