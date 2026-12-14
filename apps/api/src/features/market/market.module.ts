import { Module } from "@nestjs/common";

import { CategoriesModule } from "@/features/categories/categories.module";

import { CoinGeckoService } from "@/infrastructure/datasource/coingecko/coingecko.service";
import { DexScreenerService } from "@/infrastructure/datasource/dexscreener/dexscreener.service";
import { MARKET_FETCH } from "@/infrastructure/datasource/datasource.constants";
import { MarketController } from "./market.controller";
import { MarketsController } from "./markets.controller";
import { StockDescriptionsService } from "./stock-descriptions.service";
import { StocksService } from "./stocks.service";
import { TokenizedStocksService } from "@/infrastructure/datasource/coinbase/tokenized-stocks.service";
import { PoolsService } from "./pools/pools.service";
import { StockProfilesService } from "./profiles/stock-profiles.service";
import { UniverseService } from "./universe/universe.service";
import { LISTING_SOURCES, TEST_MARKET_READER } from "./universe/universe.types";
import { testMarket } from "./test-market";
import { createStockChain } from "@/infrastructure/chain/stock-market";
import { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";
import { CompanyService } from "@/features/company/company.service";
import { InsidersService } from "@/features/company/insiders.service";
import { NewsModule } from "@/features/news/news.module";
import { SecService } from "@/infrastructure/datasource/sec/sec.service";

@Module({
  imports: [CategoriesModule, NewsModule],
  controllers: [MarketController, MarketsController],
  providers: [
    { provide: MARKET_FETCH, useValue: fetch },
    YahooService,
    CoinGeckoService,
    DexScreenerService,
    TokenizedStocksService,
    SecService,
    CompanyService,
    InsidersService,
    // Where stocks are found. Another issuer or chain is one more source here; nothing that reads the universe changes.
    {
      provide: LISTING_SOURCES,
      useFactory: (coinbase: TokenizedStocksService) => [coinbase],
      inject: [TokenizedStocksService],
    },
    {
      provide: TEST_MARKET_READER,
      useFactory: () => testMarket(createStockChain()),
    },
    StockProfilesService,
    PoolsService,
    UniverseService,
    StocksService,
    StockDescriptionsService,
  ],
  exports: [
    YahooService,
    StocksService,
    UniverseService,
    CompanyService,
    StockDescriptionsService,
  ],
})
export class MarketModule {}
