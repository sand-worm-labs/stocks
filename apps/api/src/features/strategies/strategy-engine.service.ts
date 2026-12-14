import { buildTestPlan } from "@/features/research/test-plan";
import {
  ConflictException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
  UnprocessableEntityException,
} from "@nestjs/common";

import { reportMockData } from "@/_mockdata/reports";
import { StockDescriptionsService } from "@/features/market/stock-descriptions.service";
import { StocksService } from "@/features/market/stocks.service";
import { StrategyQueue } from "@/features/strategies/queue/strategy-queue.service";
import { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";
import { createStockChain } from "@/infrastructure/chain/stock-market";
import {
  toPoolPrices,
  readPools,
  listWalletSymbols,
} from "@/features/money/venue-prices";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import { ResearchFailure } from "@/features/research/research-failure";
import { shareOf, type GetDailyPrices } from "@/features/research/prices";
import { CompanyService } from "@/features/company/company.service";
import type { MarketPast } from "@/features/playbook/read-shares";
import { getProducer } from "@/features/research/producer.factory";
import { completeRecord } from "@/features/strategies/lifecycle/complete-record";
import { StoreConflict } from "@/features/strategies/lifecycle/store-conflict";
import {
  createStrategyService,
  ProduceContext,
  StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import type {
  StrategyRecord,
  StrategyStore,
} from "@/features/strategies/types/strategy-record";

import { StrategyNotebooks } from "./notebooks/strategy-notebooks.service";
import { NotebookPublisher } from "@/features/sandworm/notebook/notebook-publisher.service";
import { ResearchChatLogService } from "./research-chat-log.service";
import { StrategiesService } from "./strategies.service";
import type { StrategyRecord as KeptRecord } from "@/features/strategies/types/kept-record";

const DEFAULT_YEARS = 3;

// The database as the strategy steps know it
function storeOver(strategies: StrategiesService): StrategyStore {
  // The two types describe one JSON document: the database's side leaves the parts it never looks into untyped
  const read = (kept: KeptRecord) =>
    completeRecord(kept as unknown as StrategyRecord);

  return {
    async list(ownerId) {
      const kept = await strategies.list(ownerId);
      return kept.map(read);
    },
    async get(id) {
      const kept = await strategies.get(id);
      return kept && read(kept);
    },
    async listRemoved(ownerId) {
      const kept = await strategies.listRemoved(ownerId);
      return kept.map(read);
    },
    removedBefore: cutoff => strategies.findRemovedBefore(cutoff),
    purge: id => strategies.purge(id),
    async save(record) {
      try {
        return await strategies.save(record as unknown as KeptRecord);
      } catch (error) {
        if (error instanceof ConflictException) throw new StoreConflict();
        throw error;
      }
    },
    dropUnfinishedRun: (id, startedAt) =>
      strategies.dropUnfinishedRun(id, startedAt),
    countFinishedRuns: id => strategies.countFinishedRuns(id),
  };
}

// Real daily prices for research. When Yahoo's side says why a stock can't be tested, that is what the person is told, since it is about
// their stock.
function createPriceReader(yahoo: YahooService): GetDailyPrices {
  const logger = new Logger("Prices");
  return async (tickers, years = DEFAULT_YEARS) => {
    try {
      return await yahoo.getDailyPrices(tickers, years);
    } catch (error) {
      if (error instanceof UnprocessableEntityException)
        throw new ResearchFailure(error.message);
      // The person is told only that it failed, so the reason is kept here
      logger.error(`Daily prices for ${tickers.join(", ")} failed`, error);
      throw new ResearchFailure(
        "The prices could not be reached. Try again in a moment"
      );
    }
  };
}

// The steps a strategy goes through, joined to the database, the market and whoever does the research
@Injectable()
export class StrategyEngine
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(StrategyEngine.name);
  readonly store: StrategyStore;
  readonly steps: StrategyService;
  private readonly getPrices: GetDailyPrices;
  // What a ranking reads of each stock: two years of closes covers the longest thing looked back over, and what its company reported
  readonly past: MarketPast;
  // Our market on the test network, read to plan a trade and to check one that was made
  readonly chain = createStockChain();
  private trashTimer?: NodeJS.Timeout;

  constructor(
    private readonly strategies: StrategiesService,
    private readonly chatLog: ResearchChatLogService,
    private readonly notebooks: StrategyNotebooks,
    private readonly queue: StrategyQueue,
    publisher: NotebookPublisher,
    stocks: StocksService,
    yahoo: YahooService,
    company: CompanyService,
    descriptions: StockDescriptionsService
  ) {
    this.store = storeOver(strategies);
    this.getPrices = createPriceReader(yahoo);
    this.past = {
      closes: symbol => yahoo.getRecentCloses(shareOf(symbol), 2),
      accounts: symbol => company.readAccounts(shareOf(symbol)),
    };
    this.steps = createStrategyService({
      store: this.store,
      // The local stand-in until Sandworm's agent designs strategies too
      pipeline: createLocalPipeline(reportMockData[1]!),
      producer: getProducer({
        market: () => stocks.source.getStocks(),
        getPrices: this.getPrices,
        readAccounts: ticker => company.readAccounts(ticker),
        score: (symbols, weights) => descriptions.score(symbols, weights),
      }),
      prices: () => stocks.readPrices(),
      past: this.past,
      market: () => stocks.readMarket(),
      publish: (ownerId, url) => publisher.publishQuietly(ownerId, url),
    });
  }

  /// What a backtest of this strategy would run with, and why
  async readTestPlan(ownerId: string, id: string) {
    const record = await this.steps.getOwned(ownerId, id);
    return buildTestPlan(record, this.getPrices);
  }

  /// The test market's pools of the stocks that wallet strategies among these hold
  readPoolsOf(records: StrategyRecord[]) {
    return readPools(this.chain, listWalletSymbols(records));
  }

  /// What those pools price the stocks at: how the strategies are valued
  async readPoolPrices(records: StrategyRecord[]) {
    const readPoolsOf = await this.readPoolsOf(records);
    return toPoolPrices(readPoolsOf);
  }

  /// Research that Sandworm does from here runs inside this process, so the ones still marked as going when it starts were stopped by the last
  /// restart. They are said to have been interrupted, which gives the person a way to try again, instead of a card that never changes.
  onApplicationShutdown() {
    if (this.trashTimer) clearInterval(this.trashTimer);
  }

  async onApplicationBootstrap() {
    await this.emptyTrash();
    // A server that stays up for days still empties it
    this.trashTimer = setInterval(
      () => void this.emptyTrash(),
      6 * 60 * 60 * 1000
    );
    this.trashTimer.unref();
    const left = await this.strategies
      .findSandwormRunsInProgress()
      .catch((error: unknown) => {
        this.logger.error(error);
        return [];
      });
    for (const { id, ownerId } of left) {
      await this.steps
        .interruptRun(ownerId, id)
        .catch((error: unknown) => this.logger.error(error));
      // What the run was showing in the chat stops too, instead of looking as if the agent is still at work
      await this.chatLog
        .stop(id)
        .catch((error: unknown) => this.logger.error(error));
    }
    if (left.length)
      this.logger.warn(
        `${left.length} research run(s) were interrupted by the restart`
      );
  }

  /// Deletes for good what has been in the trash for a month
  private async emptyTrash() {
    try {
      const count = await this.steps.purgeExpired();
      if (count)
        this.logger.log(
          `${count} strategies were deleted for good after a month in the trash`
        );
    } catch (error) {
      this.logger.error(error);
    }
  }

  /// Puts a waiting run's work in the strategy's queue and returns at once: it takes minutes, and what goes wrong is kept on the run for the
  /// person to see. It starts once what was asked for before it is done, such as the chat answer that started it.
  startResearch(ownerId: string, id: string, context: ProduceContext) {
    const inFolder: ProduceContext = {
      ...context,
      newNotebook: (sandworm, strategy) =>
        this.notebooks.renew(sandworm, strategy, "backtest"),
    };
    this.queue
      .add(id, "research", () => this.steps.produce(ownerId, id, inFolder))
      .catch((error: unknown) => this.logger.error(error));
  }
}
