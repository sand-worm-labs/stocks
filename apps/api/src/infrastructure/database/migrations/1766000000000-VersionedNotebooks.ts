import { MigrationInterface, QueryRunner } from "typeorm";

// A strategy's research, backtest and report notebooks belong to one version of its rules and stocks, so a new version gets its own and
// the old ones stay linked. The folder and the Sources notebook are shared by every version, and are kept as version 0.
export class VersionedNotebooks1766000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(
      'ALTER TABLE "strategy_notebooks" ADD COLUMN "version" integer NOT NULL DEFAULT 0'
    );
    // What was kept so far was for the version each strategy was on
    await queryRunner.query(`UPDATE "strategy_notebooks" AS notebook
      SET "version" = strategy."current_version"
      FROM "strategies" AS strategy
      WHERE strategy."id" = notebook."strategy_id" AND notebook."kind" IN ('research', 'backtest', 'report')`);
    await queryRunner.query(
      'ALTER TABLE "strategy_notebooks" DROP CONSTRAINT "strategy_notebooks_pkey"'
    );
    await queryRunner.query(
      'ALTER TABLE "strategy_notebooks" ADD PRIMARY KEY ("strategy_id", "kind", "version")'
    );
  }

  async down(queryRunner: QueryRunner) {
    // Only the latest notebook of each kind can be kept under the old key
    await queryRunner.query(`DELETE FROM "strategy_notebooks" AS notebook
      USING "strategy_notebooks" AS newer
      WHERE newer."strategy_id" = notebook."strategy_id" AND newer."kind" = notebook."kind"
        AND newer."version" > notebook."version"`);
    await queryRunner.query(
      'ALTER TABLE "strategy_notebooks" DROP CONSTRAINT "strategy_notebooks_pkey"'
    );
    await queryRunner.query(
      'ALTER TABLE "strategy_notebooks" ADD PRIMARY KEY ("strategy_id", "kind")'
    );
    await queryRunner.query(
      'ALTER TABLE "strategy_notebooks" DROP COLUMN "version"'
    );
  }
}
