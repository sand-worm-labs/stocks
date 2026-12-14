import { Column, Entity, Index, PrimaryColumn } from "typeorm";

import type { HeadlineKind } from "@/features/news/news.types";

// A headline kept for a while, so one search serves everyone who asks about the company
@Entity("news_headlines")
export class NewsHeadline {
  @PrimaryColumn("text")
  ticker!: string;

  @PrimaryColumn("text")
  url!: string;

  @Column("text")
  title!: string;

  @Column("text")
  provider!: string;

  @Index()
  @Column({ name: "published_on", type: "date" })
  publishedOn!: string;

  @Column("text")
  kind!: HeadlineKind;
}
