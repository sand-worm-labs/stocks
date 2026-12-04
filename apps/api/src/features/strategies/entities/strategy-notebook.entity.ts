import { Column, Entity, PrimaryColumn } from "typeorm";

// Where a strategy's folder and each of its notebooks are in Sandworm, so none has to be guessed from what was said in the chat
@Entity("strategy_notebooks")
export class StrategyNotebook {
  @PrimaryColumn("text", { name: "strategy_id" }) strategyId: string;
  // "folder", or one of the notebook kinds
  @PrimaryColumn("text") kind: string;
  @Column("text") url: string;
}
