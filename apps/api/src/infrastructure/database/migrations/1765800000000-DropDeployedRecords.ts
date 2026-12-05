import { MigrationInterface, QueryRunner } from "typeorm";

// What is deployed is read from the indexer now, so only drafts are kept
export class DropDeployedRecords1765800000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query('DROP TABLE "published_funds"');
    await queryRunner.query('DROP INDEX "baskets_address"');
    await queryRunner.query('ALTER TABLE "baskets" DROP COLUMN "address"');
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query('ALTER TABLE "baskets" ADD "address" text');
    await queryRunner.query(
      'CREATE UNIQUE INDEX "baskets_address" ON "baskets" ("address")'
    );
    await queryRunner.query(`CREATE TABLE "published_funds" (
      "address" text PRIMARY KEY NOT NULL,
      "owner_id" uuid NOT NULL,
      "strategy_id" text NOT NULL,
      "name" text NOT NULL,
      "symbol" text NOT NULL,
      "stocks" jsonb NOT NULL,
      "manager" text NOT NULL,
      "block" numeric(20,0) NOT NULL,
      "published_at" timestamp with time zone DEFAULT now() NOT NULL
    )`);
  }
}
