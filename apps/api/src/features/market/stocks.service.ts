import { Injectable } from "@nestjs/common";

import { CategoriesService } from "@/features/categories/categories.service";
import { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";

import { addPriceHistory, HISTORY_YEARS } from "./price-history";
import { createStockSource, StockSource } from "./stock-source";
import { UniverseService } from "./universe/universe.service";

// The stocks the product offers, each with its share's price on top
@Injectable()
export class StocksService {
  readonly source: StockSource;

  constructor(
    universe: UniverseService,
    categories: CategoriesService,
    private readonly yahoo: YahooService
  ) {
    this.source = createStockSource(
      () => universe.listStocks(),
      () => categories.list()
    );
  }

  /// Today's price of each stock on offer, by symbol
  async readPrices(): Promise<Record<string, number>> {
    const stocks = await this.source.getStocks();
    return Object.fromEntries(
      stocks.flatMap(({ symbol, price }) => (price ? [[symbol, price]] : []))
    );
  }

  /// The stocks on offer, with the daily closes of those named: what the rules about the market are checked against
  async readStocksWithHistory(symbols: string[]) {
    const stocks = await this.source.getStocks();
    return addPriceHistory(stocks, symbols, ticker =>
      this.yahoo.getRecentCloses(ticker, HISTORY_YEARS)
    );
  }

  /// What the agent looks at when it designs and researches a strategy
  async readMarket() {
    const [stocks, categories] = await Promise.all([
      this.source.getStocks(),
      this.source.getCategories(),
    ]);
    return { stocks, categories };
  }
}
