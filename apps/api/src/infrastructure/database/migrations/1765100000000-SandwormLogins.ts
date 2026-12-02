import { MigrationInterface, QueryRunner } from 'typeorm';

// The person's login on Sandworm, sealed, kept here instead of in a cookie of theirs: a cookie runs out or goes missing, and then they were
// asked to sign in again
export class SandwormLogins1765100000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`CREATE TABLE "sandworm_logins" (
      "user_id" uuid PRIMARY KEY,
      "sealed" text NOT NULL,
      "updated_at" timestamptz NOT NULL DEFAULT now()
    )`);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query('DROP TABLE "sandworm_logins"');
  }
}
