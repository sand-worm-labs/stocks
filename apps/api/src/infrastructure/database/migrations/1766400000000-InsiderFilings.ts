import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";

// What directors and officers reported buying and selling, kept so each filing is fetched from the SEC only once
export class InsiderFilings1766400000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.createTable(
      new Table({
        name: "insider_filings",
        columns: [
          { name: "accession", type: "text", isPrimary: true },
          { name: "ticker", type: "text" },
          { name: "filed_on", type: "date" },
          { name: "url", type: "text" },
          { name: "owner", type: "text" },
          { name: "is_insider", type: "boolean" },
          { name: "bought", type: "double precision" },
          { name: "sold", type: "double precision" },
        ],
      })
    );
    await queryRunner.createIndex(
      "insider_filings",
      new TableIndex({ columnNames: ["ticker", "filed_on"] })
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.dropTable("insider_filings");
  }
}
