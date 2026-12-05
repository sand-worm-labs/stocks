import { MigrationInterface, QueryRunner } from "typeorm";

// The rules a vault or fund was made with: what the app has to work out for it afterwards is worked out from these, not from the strategy,
// which may since have changed
export class VaultRules1766000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(
      `ALTER TABLE "private_vaults" ADD "rules" jsonb NOT NULL DEFAULT '[]'`
    );
    await queryRunner.query(
      `ALTER TABLE "published_funds" ADD "rules" jsonb NOT NULL DEFAULT '[]'`
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query('ALTER TABLE "published_funds" DROP COLUMN "rules"');
    await queryRunner.query('ALTER TABLE "private_vaults" DROP COLUMN "rules"');
  }
}
