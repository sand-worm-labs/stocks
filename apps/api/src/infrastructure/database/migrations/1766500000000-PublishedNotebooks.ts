import { MigrationInterface, QueryRunner, Table } from "typeorm";

// The public address of each notebook Stocks has published, by whose it is
export class PublishedNotebooks1766500000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.createTable(
      new Table({
        name: "published_notebooks",
        columns: [
          { name: "user_id", type: "text", isPrimary: true },
          { name: "document_id", type: "text", isPrimary: true },
          { name: "url", type: "text" },
        ],
      })
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.dropTable("published_notebooks");
  }
}
