import { MigrationInterface, QueryRunner } from "typeorm";

// A strategy's folder in Sandworm and the research, backtest and report notebooks in it
export class StrategyNotebooks1765500000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`CREATE TABLE "strategy_notebooks" (
      "strategy_id" text NOT NULL REFERENCES "strategies" ("id") ON DELETE CASCADE,
      "kind" text NOT NULL,
      "url" text NOT NULL,
      PRIMARY KEY ("strategy_id", "kind")
    )`);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query('DROP TABLE "strategy_notebooks"');
  }
}
