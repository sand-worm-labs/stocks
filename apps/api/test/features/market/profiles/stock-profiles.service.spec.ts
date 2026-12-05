import { DataSource } from "typeorm";

import { StockProfile } from "@/features/market/profiles/stock-profile.entity";
import { StockProfilesService } from "@/features/market/profiles/stock-profiles.service";
import type { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";
import { dataSourceOptions } from "@/infrastructure/database/data-source";
import { ownDatabase } from "../../../support/own-database";

const PFIZER = { ticker: "PFE", name: "Pfizer Inc" };

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("the company profiles that are kept", () => {
  let dataSource: DataSource;
  let service: StockProfilesService;
  let sector: string;

  beforeAll(async () => {
    // A database of its own, as another spec empties the tables of the shared one while this one runs
    dataSource = await new DataSource({
      ...dataSourceOptions,
      url: await ownDatabase(url!, "stocks_profiles_test"),
    }).initialize();
  });
  afterAll(() => dataSource.destroy());
  beforeEach(async () => {
    await dataSource.getRepository(StockProfile).clear();
    sector = "Healthcare";
    const yahoo = {
      search: async () => [
        { symbol: "PFE", name: "Pfizer Inc.", isEquity: true, sector },
      ],
    } as unknown as YahooService;
    service = new StockProfilesService(dataSource, yahoo);
  });

  const fill = async () => {
    service.fillMissing([PFIZER]);
    await service.waitUntilFilled();
  };

  it("keeps what was looked up, and does not look again while it is fresh", async () => {
    await fill();
    sector = "Energy";
    await fill();

    const known = await service.listKnown();
    expect(known.get("PFE")).toEqual({
      isListed: true,
      sector: "Healthcare",
      industry: undefined,
    });
  });

  it("replaces a profile that has gone out of date", async () => {
    await fill();
    const longAgo = new Date("2020-01-01T00:00:00.000Z");
    await dataSource
      .getRepository(StockProfile)
      .update("PFE", { fetchedAt: longAgo });
    sector = "Energy";
    await fill();

    const rows = await dataSource.getRepository(StockProfile).find();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.sector).toBe("Energy");
    expect(rows[0]!.fetchedAt.getTime()).toBeGreaterThan(longAgo.getTime());
  });
});
