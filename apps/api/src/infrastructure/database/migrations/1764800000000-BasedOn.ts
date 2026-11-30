import { MigrationInterface, QueryRunner } from 'typeorm';

// A strategy that is a revision of another says which one and what was changed, so the two can be compared and the history of a strategy can be
// followed. Strategies made before this are not revisions of anything, which is what null says.
export class BasedOn1764800000000 implements MigrationInterface {
  name = 'BasedOn1764800000000';

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`ALTER TABLE "strategies" ADD "based_on" jsonb`);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(`ALTER TABLE "strategies" DROP COLUMN "based_on"`);
  }
}
