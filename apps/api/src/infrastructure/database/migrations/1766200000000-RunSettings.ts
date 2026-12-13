import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

// What the person asked a backtest to run with, apart from the rules, so a run that is tried again tests the same thing
export class RunSettings1766200000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.addColumn(
      "research_runs",
      new TableColumn({ name: "settings", type: "jsonb", isNullable: true })
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.dropColumn("research_runs", "settings");
  }
}
