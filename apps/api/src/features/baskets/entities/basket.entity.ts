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

// A basket as designed. It is a draft until it is deployed, after which its contract is what it is.
@Entity("baskets")
export class Basket {
  @PrimaryColumn("text") id: string;
  @Column("uuid", { name: "owner_id" }) ownerId: string;
  @Column("text") name: string;
  @Column("text") symbol: string;
  @Column("text") visibility: Visibility;
  @Column("text") weighting: Weighting;
  @Column("jsonb") stocks: BasketStock[];
  // Where it is deployed, once it is
  @Column("text", { nullable: true }) address?: string | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
