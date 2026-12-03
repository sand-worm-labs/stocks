import { MigrationInterface, QueryRunner } from "typeorm";

// The card of questions a message asks, and whether it has been answered, kept apart from its blocks as a proposed step is
export class MessageQuestions1765300000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(
      'ALTER TABLE "agent_messages" ADD COLUMN "questions" jsonb'
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(
      'ALTER TABLE "agent_messages" DROP COLUMN "questions"'
    );
  }
}
