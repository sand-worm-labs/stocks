import { MigrationInterface, QueryRunner } from "typeorm";

// The wallet that sent a trade made on the chain, kept with the trade: a strategy is only traded again from that wallet
export class LedgerWallet1765000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query('ALTER TABLE "ledger" ADD "wallet" text');
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query('ALTER TABLE "ledger" DROP COLUMN "wallet"');
  }
}
