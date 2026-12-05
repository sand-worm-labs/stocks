import { Module } from "@nestjs/common";

import { AccountsModule } from "@/features/accounts/accounts.module";
import { AuthModule } from "@/features/auth/auth.module";
import { BasketsModule } from "@/features/baskets/baskets.module";
import { MarketModule } from "@/features/market/market.module";
import { StrategiesModule } from "@/features/strategies/strategies.module";
import { IndexerModule } from "@/infrastructure/indexer/indexer.module";

import { InvestController } from "./invest.controller";
import { InvestService } from "./invest.service";
import { KeeperController } from "./keeper.controller";

// Putting money into baskets, published strategies and private vaults, from the person's own wallet
@Module({
  imports: [
    AccountsModule,
    AuthModule,
    BasketsModule,
    IndexerModule,
    MarketModule,
    StrategiesModule,
  ],
  controllers: [KeeperController, InvestController],
  providers: [InvestService],
})
export class InvestModule {}
