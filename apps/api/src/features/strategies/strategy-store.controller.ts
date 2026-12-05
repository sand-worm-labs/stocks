import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Put,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { isUUID } from "class-validator";

import { StrategiesService } from "./strategies.service";
import { StrategyEngine } from "./strategy-engine.service";
import { StocksService } from "@/features/market/stocks.service";
import { checkPrices } from "@/features/money/price-checks";
import { toPoolPrices } from "@/features/money/venue-prices";
import type { StrategyRecord as EngineRecord } from "@/features/strategies/types/strategy-record";
import { StrategyRecord } from "@/features/strategies/types/kept-record";

// Records as they are kept, for the web app's server, which reads them to draw its pages (with the service key)
@ApiTags("Strategy store")
@Controller("internal/strategies")
export class StrategyStoreController {
  constructor(
    private readonly strategies: StrategiesService,
    private readonly engine: StrategyEngine,
    private readonly stocks: StocksService
  ) {}

  @Get()
  async list(@Query("ownerId") ownerId: string) {
    if (!isUUID(ownerId)) return [];
    const records = await this.strategies.list(ownerId);
    return this.withPoolPrices(records);
  }

  // The tokens that strategies hold, for the market maker that keeps their pools live on the test network (with the service key)
  @Get("held-symbols")
  listHeldSymbols() {
    return this.strategies.listHeldSymbols();
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const record = await this.strategies.get(id);
    // What is in the trash is gone as far as the web app's pages go, including a link someone was given to its report
    if (!record || record.deletedAt)
      throw new NotFoundException("That strategy was not found");
    const [priced] = await this.withPoolPrices([record]);
    return priced;
  }

  // A wallet's strategy goes with the prices it is valued at, which the web app's pages draw it with, and with whatever is wrong with them.
  // Both are read each time and never kept.
  private async withPoolPrices(records: StrategyRecord[]) {
    if (!records.some(({ funding }) => funding?.mode === "live"))
      return records;
    // The engine's type and this one describe one JSON document; the engine's side names the parts this one leaves untyped
    const engineRecords = records as unknown as EngineRecord[];
    const [pools, market] = await Promise.all([
      this.engine.readPoolsOf(engineRecords),
      this.stocks.readPrices().catch(() => ({})),
    ]);
    const poolPrices = toPoolPrices(pools);

    return records.map(record => {
      if (record.funding?.mode !== "live") return record;
      // A strategy that is closed holds nothing, so there is nothing to warn of
      const held = record.status === "live" ? record.holdings : [];
      return {
        ...record,
        poolPrices,
        priceChecks: checkPrices(held, pools, market),
      };
    });
  }

  // The body is the whole record, so it is not a class the validation pipe would strip down
  @Put(":id")
  async save(@Param("id") id: string, @Body() record: StrategyRecord) {
    if (record.id !== id)
      throw new BadRequestException("The strategy does not match its address");
    if (!isUUID(record.ownerId))
      throw new BadRequestException(
        "A strategy belongs to an account, which has a uuid for an id"
      );
    return { revision: await this.strategies.save(record) };
  }
}
