import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

// A person's own key on OpenRouter, which their AI runs on. What the key may still spend is their credit, and OpenRouter keeps that count.
// The key itself spends money, so it is kept sealed and never sent to the browser. `hash` is how OpenRouter names it.
@Entity("model_keys")
export class ModelKeyRow {
  @PrimaryColumn("uuid", { name: "user_id" }) userId: string;
  @Column("text") hash: string;
  @Column("text") sealed: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
