import { Module } from "@nestjs/common";

import { AccountsModule } from "@/features/accounts/accounts.module";
import { AuthModule } from "@/features/auth/auth.module";
import { CreditsModule } from "@/features/credits/credits.module";
import { MarketModule } from "@/features/market/market.module";
import { IndexerModule } from "@/infrastructure/indexer/indexer.module";

import { BasketsController } from "./baskets.controller";
import { BasketsService } from "./baskets.service";
import { SuggestBasket } from "./suggest-basket.service";

// Many stocks held together as one token, as a person designs them
@Module({
  imports: [
    AccountsModule,
    AuthModule,
    CreditsModule,
    IndexerModule,
    MarketModule,
  ],
  controllers: [BasketsController],
  providers: [BasketsService, SuggestBasket],
  exports: [BasketsService],
})
export class BasketsModule {}
