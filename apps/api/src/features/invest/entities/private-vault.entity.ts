import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

import { numeric } from "@/common/utils/transformers/numeric.transformer";
import type { RuleSpec } from "@/features/strategies/rules/spec";

// A strategy put on chain for its owner alone. The money and the rules are in the contract at `address`; this is what lists it.
@Entity("private_vaults")
export class PrivateVault {
  @PrimaryColumn("text") address: string;
  @Column("uuid", { name: "owner_id" }) ownerId: string;
  @Column("text", { name: "strategy_id" }) strategyId: string;
  @Column("text") name: string;
  @Column("jsonb") stocks: string[];
  // As the contract was made with them
  @Column("jsonb") rules: RuleSpec[];
  // The wallet that made it: the only one that can put money in or take it out
  @Column("text") wallet: string;
  // Where the worker starts reading what was put in
  @Column("numeric", { precision: 20, scale: 0, transformer: numeric })
  block: number;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
