import { CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

import type { HeadlineKind } from "@/features/news/news.types";

// Our own note that something of a kind was reported about a company on a day. It is kept after the headlines go, so that whether such news
// ever moved a price can be tested later.
@Entity("company_events")
export class CompanyEvent {
  @PrimaryColumn("text")
  ticker!: string;

  @PrimaryColumn("text")
  kind!: HeadlineKind;

  @PrimaryColumn({ name: "happened_on", type: "date" })
  happenedOn!: string;

  @CreateDateColumn({ name: "noted_at", type: "timestamptz" })
  notedAt!: Date;
}
