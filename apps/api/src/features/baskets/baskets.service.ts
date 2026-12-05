import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { DataSource } from "typeorm";

import { StocksService } from "@/features/market/stocks.service";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";

import { MAX_BASKETS } from "./basket.constants";
import type { BasketInput } from "./basket.schema";
import { resolveStocks } from "./basket-stocks";
import { summaryOf, viewOf } from "./basket-view";
import { Basket } from "./entities/basket.entity";

// A person's baskets. Every read and write names the owner, so one person can't reach another's.
@Injectable()
export class BasketsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly stocks: StocksService
  ) {}

  async list(ownerId: string) {
    const kept = await this.baskets.find({
      where: { ownerId },
      order: { updatedAt: "DESC" },
    });
    return kept.map(summaryOf);
  }

  async one(ownerId: string, id: string) {
    const basket = await this.owned(ownerId, id);
    const market = await this.stocks.source.getStocks();
    return viewOf(basket, market);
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
    if (basket.address)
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
