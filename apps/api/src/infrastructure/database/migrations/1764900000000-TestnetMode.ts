import { MigrationInterface, QueryRunner } from "typeorm";

// Trading with no real money is called testnet trading (it was "paper trading"). The mode a strategy was started in is stored, so the stored
// word changes with it: strategies already trading that way are moved over, and the table only accepts the new word.
export class TestnetMode1764900000000 implements MigrationInterface {
  name = "TestnetMode1764900000000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(
      `ALTER TABLE "strategies" DROP CONSTRAINT "strategies_mode"`
    );
    await queryRunner.query(
      `UPDATE "strategies" SET "mode" = 'testnet' WHERE "mode" = 'paper'`
    );
    await queryRunner.query(
      `ALTER TABLE "strategies" ADD CONSTRAINT "strategies_mode" CHECK ("mode" in ('testnet', 'wallet'))`
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(
      `ALTER TABLE "strategies" DROP CONSTRAINT "strategies_mode"`
    );
    await queryRunner.query(
      `UPDATE "strategies" SET "mode" = 'paper' WHERE "mode" = 'testnet'`
    );
    await queryRunner.query(
      `ALTER TABLE "strategies" ADD CONSTRAINT "strategies_mode" CHECK ("mode" in ('paper', 'wallet'))`
    );
  }
}
