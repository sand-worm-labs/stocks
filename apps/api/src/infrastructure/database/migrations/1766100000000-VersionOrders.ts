import { MigrationInterface, QueryRunner } from "typeorm";

// A strategy made ready to buy without research has orders but no run to keep them with, so they are kept with its version
export class VersionOrders1766100000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(
      'ALTER TABLE "strategy_versions" ADD COLUMN "orders" jsonb'
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(
      'ALTER TABLE "strategy_versions" DROP COLUMN "orders"'
    );
  }
}
