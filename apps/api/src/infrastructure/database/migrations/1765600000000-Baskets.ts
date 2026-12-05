import { MigrationInterface, QueryRunner } from "typeorm";

// Baskets people design: the stocks and how they are weighted
export class Baskets1765600000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`CREATE TABLE "baskets" (
      "id" text PRIMARY KEY NOT NULL,
      "owner_id" uuid NOT NULL,
      "name" text NOT NULL,
      "symbol" text NOT NULL,
      "visibility" text NOT NULL,
      "weighting" text NOT NULL,
      "stocks" jsonb NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    )`);
    await queryRunner.query(
      'CREATE INDEX "baskets_owner" ON "baskets" ("owner_id")'
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query('DROP TABLE "baskets"');
  }
}
