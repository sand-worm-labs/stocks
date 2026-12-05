import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";

import type { Visibility, Weighting } from "../basket.constants";

// `weight` is only kept for a basket weighted by the person's own numbers
export type BasketStock = { symbol: string; weight?: number };

// A basket as designed. Only the draft is kept: once deployed, its contract is what it is, and the indexer says where.
@Entity("baskets")
export class Basket {
  @PrimaryColumn("text") id: string;
  @Column("uuid", { name: "owner_id" }) ownerId: string;
  @Column("text") name: string;
  @Column("text") symbol: string;
  @Column("text") visibility: Visibility;
  @Column("text") weighting: Weighting;
  @Column("jsonb") stocks: BasketStock[];
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
