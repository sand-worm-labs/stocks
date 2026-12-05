import { MigrationInterface, QueryRunner } from "typeorm";

// Each person's own key for their AI
export class ModelKeys1765900000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`CREATE TABLE "model_keys" (
      "user_id" uuid PRIMARY KEY NOT NULL,
      "hash" text NOT NULL,
      "sealed" text NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    )`);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query('DROP TABLE "model_keys"');
  }
}
