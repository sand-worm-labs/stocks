import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";

// News is searched once and shared: the headlines kept for a month, each search noted so the free allowances aren't spent twice over, and
// what kind of news was reported kept for good
export class News1766300000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.createTable(
      new Table({
        name: "news_headlines",
        columns: [
          { name: "ticker", type: "text", isPrimary: true },
          { name: "url", type: "text", isPrimary: true },
          { name: "title", type: "text" },
          { name: "provider", type: "text" },
          { name: "published_on", type: "date" },
          { name: "kind", type: "text" },
        ],
      })
    );
    await queryRunner.createIndex(
      "news_headlines",
      new TableIndex({ columnNames: ["published_on"] })
    );
    await queryRunner.createTable(
      new Table({
        name: "news_checks",
        columns: [
          {
            name: "id",
            type: "int",
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment",
          },
          { name: "ticker", type: "text" },
          { name: "provider", type: "text" },
          { name: "checked_at", type: "timestamptz" },
          { name: "is_answered", type: "boolean" },
        ],
      })
    );
    await queryRunner.createIndex(
      "news_checks",
      new TableIndex({ columnNames: ["ticker", "checked_at"] })
    );
    await queryRunner.createIndex(
      "news_checks",
      new TableIndex({ columnNames: ["provider", "checked_at"] })
    );
    await queryRunner.createTable(
      new Table({
        name: "company_events",
        columns: [
          { name: "ticker", type: "text", isPrimary: true },
          { name: "kind", type: "text", isPrimary: true },
          { name: "happened_on", type: "date", isPrimary: true },
          { name: "noted_at", type: "timestamptz", default: "now()" },
        ],
      })
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.dropTable("company_events");
    await queryRunner.dropTable("news_checks");
    await queryRunner.dropTable("news_headlines");
  }
}
