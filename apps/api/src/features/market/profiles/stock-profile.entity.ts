import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

// What is known of the company behind a tokenized stock, looked up once and kept
@Entity("stock_profiles")
export class StockProfile {
  @PrimaryColumn("text") ticker: string;
  @Column("text") name: string;
  @Column("text", { nullable: true }) sector: string | null;
  @Column("text", { nullable: true }) industry: string | null;
  @Column("boolean", { name: "is_listed" }) isListed: boolean;
  @Column("text") source: "yahoo";
  @CreateDateColumn({ name: "fetched_at", type: "timestamptz" })
  fetchedAt: Date;
}
