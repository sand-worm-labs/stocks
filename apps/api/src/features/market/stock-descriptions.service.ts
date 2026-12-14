import { Injectable } from "@nestjs/common";

import { CompanyService } from "@/features/company/company.service";
import { InsidersService } from "@/features/company/insiders.service";
import { describeStocks } from "@/features/playbook/describe-stocks";
import { MOST_MEASURED } from "@/features/playbook/measure-stocks";
import { shareOf } from "@/features/research/prices";
import type { ScoredStock } from "@/features/research/scorecard-snapshot";
import { MEASURES } from "@/features/scorecard/scales";
import type { Weights } from "@/features/scorecard/score";
import { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";

import { StocksService } from "./stocks.service";

/// Everything known of some of the stocks on offer, as the app, an agent and a report all see it
@Injectable()
export class StockDescriptionsService {
  constructor(
    private readonly stocks: StocksService,
    private readonly yahoo: YahooService,
    private readonly company: CompanyService,
    private readonly insiders: InsidersService
  ) {}

  /// Only stocks on offer are looked at
  async describe(symbols: string[], weights: Weights) {
    const { stocks } = await this.stocks.readMarket();
    const named = symbols.map(symbol => symbol.trim().toLowerCase());
    const offered = stocks
      .filter(({ symbol }) => named.includes(symbol.toLowerCase()))
      .slice(0, MOST_MEASURED);
    // A company that isn't listed has no share price, and another may trade under its ticker
    const unlisted = new Set(
      offered.filter(({ preIpo }) => preIpo).map(({ symbol }) => symbol)
    );
    const names = new Map(offered.map(({ symbol, name }) => [symbol, name]));
    const past = {
      closes: async (symbol: string) =>
        unlisted.has(symbol)
          ? []
          : this.yahoo.getRecentCloses(shareOf(symbol), 2),
      accounts: (symbol: string) =>
        this.company.readAccounts(shareOf(symbol), names.get(symbol)),
    };
    const readers = {
      past,
      readWarnings: (ticker: string, name: string) =>
        this.company.readWarnings(ticker, name),
      readInsiders: (ticker: string, name: string) =>
        this.insiders.read(ticker, name),
    };
    return describeStocks(offered, readers, weights);
  }

  /// Their marks, with the figures behind them, to keep with a report
  async score(symbols: string[], weights: Weights): Promise<ScoredStock[]> {
    const { stocks } = await this.describe(symbols, weights);
    const { stocks: offered } = await this.stocks.readMarket();
    return stocks.map(stock => {
      const figures = Object.fromEntries(
        MEASURES.flatMap(measure => {
          const figure = stock[measure];
          return figure === undefined ? [] : [[measure, figure]];
        })
      );
      const known = offered.find(one => one.symbol === stock.symbol);
      return {
        symbol: stock.symbol,
        name: known?.name ?? stock.symbol,
        scorecard: stock.scorecard,
        figures,
      };
    });
  }
}
