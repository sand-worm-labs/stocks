import { MigrationInterface, QueryRunner } from "typeorm";

// The strategies put on chain for their owner alone
export class PrivateVaults1765800000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`CREATE TABLE "private_vaults" (
      "address" text PRIMARY KEY NOT NULL,
      "owner_id" uuid NOT NULL,
      "strategy_id" text NOT NULL,
      "name" text NOT NULL,
      "stocks" jsonb NOT NULL,
      "wallet" text NOT NULL,
      "block" numeric(20,0) NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    )`);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query('DROP TABLE "private_vaults"');
  }
}
