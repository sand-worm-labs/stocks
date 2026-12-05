import { Module } from "@nestjs/common";

import { AuthModule } from "@/features/auth/auth.module";
import { BasketsModule } from "@/features/baskets/baskets.module";
import { StrategiesModule } from "@/features/strategies/strategies.module";

import { FundKeeperController } from "./fund-keeper.controller";
import { InvestController } from "./invest.controller";
import { InvestService } from "./invest.service";

// Putting money into baskets and published strategies, from the person's own wallet
@Module({
  imports: [AuthModule, BasketsModule, StrategiesModule],
  controllers: [FundKeeperController, InvestController],
  providers: [InvestService],
})
export class InvestModule {}
