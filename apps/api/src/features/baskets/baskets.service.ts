import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { DataSource } from "typeorm";

import { AccountsService } from "@/features/accounts/accounts.service";
import { StocksService } from "@/features/market/stocks.service";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";
import { TRADE_CHAIN } from "@/features/strategies/trading/trade.constants";
import { IndexerService } from "@/infrastructure/indexer/indexer.service";

import { MAX_BASKETS } from "./basket.constants";
import type { BasketInput } from "./basket.schema";
import { resolveStocks } from "./basket-stocks";
import { summaryOf, viewOf } from "./basket-view";
import { deployedAddresses } from "./deployed-ref";
import { Basket } from "./entities/basket.entity";

// A person's baskets. Every read and write names the owner, so one person can't reach another's.
@Injectable()
export class BasketsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly stocks: StocksService,
    private readonly accounts: AccountsService,
    private readonly indexer: IndexerService
  ) {}

  async list(ownerId: string) {
    const kept = await this.baskets.find({
      where: { ownerId },
      order: { updatedAt: "DESC" },
    });
    const ids = kept.map(({ id }) => id);
    const addresses = await this.shownAddresses(ownerId, ids);
    return kept.map(basket => summaryOf(basket, addresses.get(basket.id)));
  }

  async one(ownerId: string, id: string) {
    const basket = await this.owned(ownerId, id);
    const market = await this.stocks.source.getStocks();
    const addresses = await this.shownAddresses(ownerId, [id]);
    return viewOf(basket, market, addresses.get(id));
  }

  // Where the draft is deployed, if it is. Fails when that can't be known, so nothing is done on a guess.
  async addressOf(ownerId: string, id: string) {
    const [{ baskets }, wallets] = await Promise.all([
      this.indexer.deployed(),
      this.accounts.wallets(ownerId, TRADE_CHAIN.id),
    ]);
    return deployedAddresses([id], baskets, wallets).get(id);
  }

  // For showing only: a list of drafts is still worth having while the indexer is away
  private async shownAddresses(ownerId: string, ids: string[]) {
    try {
      const { baskets } = await this.indexer.deployed();
      const wallets = await this.accounts.wallets(ownerId, TRADE_CHAIN.id);
      return deployedAddresses(ids, baskets, wallets);
    } catch {
      return new Map<string, string>();
    }
  }

  async create(ownerId: string, input: BasketInput) {
    const count = await this.baskets.countBy({ ownerId });
    if (count >= MAX_BASKETS)
      throw new StrategyError(
        `You have ${MAX_BASKETS} baskets, the most there can be. Delete one first`,
        409
      );
    return this.keep({ id: randomUUID(), ownerId }, input);
  }

  async replace(ownerId: string, id: string, input: BasketInput) {
    await this.draft(ownerId, id);
    return this.keep({ id, ownerId }, input);
  }

  async remove(ownerId: string, id: string) {
    await this.draft(ownerId, id);
    await this.baskets.delete({ id, ownerId });
    return { deleted: id };
  }

  private async keep(key: { id: string; ownerId: string }, input: BasketInput) {
    const market = await this.stocks.source.getStocks();
    const stocks = resolveStocks(input.stocks, market, input.weighting);
    await this.baskets.save({ ...input, ...key, stocks });
    // Read back, for the times the database set
    const kept = await this.owned(key.ownerId, key.id);
    return viewOf(kept, market);
  }

  // What is deployed holds people's money under the stocks it was made with, so what is kept about it can't change or go
  private async draft(ownerId: string, id: string) {
    const basket = await this.owned(ownerId, id);
    const address = await this.addressOf(ownerId, id);
    if (address)
      throw new StrategyError(
        "It is deployed, so it can't be changed or deleted",
        409
      );
    return basket;
  }

  async owned(ownerId: string, id: string) {
    const basket = await this.baskets.findOneBy({ id, ownerId });
    if (!basket) throw new StrategyError("That basket wasn't found", 404);
    return basket;
  }

  private get baskets() {
    return this.dataSource.getRepository(Basket);
  }
}
