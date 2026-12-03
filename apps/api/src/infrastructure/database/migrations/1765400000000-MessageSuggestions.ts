import { MigrationInterface, QueryRunner } from "typeorm";

// The replies a model offered under its answer, kept with that message so they are the same on every page and device
export class MessageSuggestions1765400000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(
      'ALTER TABLE "agent_messages" ADD COLUMN "suggestions" jsonb'
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(
      'ALTER TABLE "agent_messages" DROP COLUMN "suggestions"'
    );
  }
}
