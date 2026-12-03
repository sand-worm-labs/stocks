import { MigrationInterface, QueryRunner } from "typeorm";

// What a strategy was built around and who chose it (the person's AI, or the fixed rules reading the idea), kept with its rules, so what is
// said about whether Base has it judges the stocks that were chosen and not the idea's raw words
export class DesignFocus1765200000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(
      'ALTER TABLE "strategy_versions" ADD COLUMN "focus" jsonb'
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(
      'ALTER TABLE "strategy_versions" DROP COLUMN "focus"'
    );
  }
}
