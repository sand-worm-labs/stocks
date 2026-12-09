import { Module } from "@nestjs/common";

import { AccountsModule } from "@/features/accounts/accounts.module";

import { GasController } from "./gas.controller";
import { GasService } from "./gas.service";

// The ETH that pays for a test wallet's transactions, so nobody has to find some first
@Module({
  imports: [AccountsModule],
  controllers: [GasController],
  providers: [GasService],
  exports: [GasService],
})
export class GasModule {}
