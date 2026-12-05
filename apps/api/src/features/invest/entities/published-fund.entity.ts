import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

import { numeric } from "@/common/utils/transformers/numeric.transformer";
import type { RuleSpec } from "@/features/strategies/rules/spec";

// A strategy published for others to invest in. The money and the rules are in the contract at `address`; this is what lists it.
@Entity("published_funds")
export class PublishedFund {
  @PrimaryColumn("text") address: string;
  @Column("uuid", { name: "owner_id" }) ownerId: string;
  @Column("text", { name: "strategy_id" }) strategyId: string;
  @Column("text") name: string;
  @Column("text") symbol: string;
  @Column("jsonb") stocks: string[];
  // As the contract was made with them
  @Column("jsonb") rules: RuleSpec[];
  // The wallet that published it, which manages it
  @Column("text") manager: string;
  // Where the worker starts reading what was invested
  @Column("numeric", { precision: 20, scale: 0, transformer: numeric })
  block: number;
  @CreateDateColumn({ name: "published_at", type: "timestamptz" })
  publishedAt: Date;
}
