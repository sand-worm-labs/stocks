import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

// One request made of a news source: how often a company is searched, and how much of the day's allowance is used, are counted from these
@Entity("news_checks")
@Index(["ticker", "checkedAt"])
@Index(["provider", "checkedAt"])
export class NewsCheck {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column("text")
  ticker!: string;

  @Column("text")
  provider!: string;

  @Column({ name: "checked_at", type: "timestamptz" })
  checkedAt!: Date;

  @Column({ name: "is_answered", type: "boolean" })
  isAnswered!: boolean;
}
