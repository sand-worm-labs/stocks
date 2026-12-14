import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";

import { ForPeople } from "@/core/decorators/for-people.decorator";
import { readWeights } from "@/features/scorecard/read-weights";
import { findThemeStocks } from "./matching/theme-search";
import { isBuyable } from "./stock";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-lifecycle";

import { StockDescriptionsService } from "./stock-descriptions.service";
import { StocksService } from "./stocks.service";

// The stocks as the app and agents see them. (`/market` is the raw prices underneath, for the web app's server.)
@ApiTags("Markets")
@ForPeople()
@Controller("markets")
export class MarketsController {
  constructor(
    private readonly stocks: StocksService,
    private readonly descriptions: StockDescriptionsService
  ) {}

  // Without each one's price history, a chart's worth of numbers that is for a page to draw
  @Get("stocks")
  async list(@Query("theme") theme?: string) {
    const market = await this.stocks.readMarket();
    const stocks = theme ? findThemeStocks(theme, market) : market.stocks;
    return stocks.map(({ series: _series, ...stock }) => ({
      ...stock,
      isBuyable: isBuyable(stock),
    }));
  }

  // One stock in full. Only one that can be bought has a page.
  @Get("stocks/:symbol")
  async getOne(@Param("symbol") symbol: string) {
    const found = await this.stocks.source.getStockDetail(symbol);
    if (!found)
      throw new StrategyError(
        "That stock isn't on offer, or has no token to buy yet",
        404
      );
    return found;
  }

  // How the named stocks have behaved, what their companies reported, their marks on the scorecard (weighted as asked), who has been
  // dealing in them, anything to be wary of, and the methods there are for picking and splitting them. Only stocks on offer are looked at.
  @Get("measures")
  async measure(
    @Query("symbols") symbols = "",
    @Query("weights") weights = ""
  ) {
    const named = symbols.split(",");
    return this.descriptions.describe(named, readWeights(weights));
  }

  @Get("summary")
  async getSummary() {
    const [summary, categories] = await Promise.all([
      this.stocks.source.getMarketSummary(),
      this.stocks.source.getCategories(),
    ]);
    return { summary, categories };
  }
}
