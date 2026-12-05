import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { randomUUID } from "node:crypto";
import { DataSource } from "typeorm";

import { marketFetch } from "../../support/market-fixture";
import { ownDatabase } from "../../support/own-database";
import { stubEnv, unstubAllEnvs } from "../../support/env";

const ME = "11111111-1111-4111-8111-111111111111";
const THEM = "22222222-2222-4222-8222-222222222222";
const SITE = {
  host: "localhost:4000",
  "x-forwarded-host": "stocks.test",
  origin: "http://stocks.test",
};
const at = (digit: string) => `0x${digit.repeat(40)}`;

// The invest routes that need no chain, on the real app with a real database. Set TEST_DATABASE_URL to run it.
const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("what can be invested in", () => {
  let app: NestFastifyApplication;
  let mine: string;
  let deployedId: string;

  const call = (method: "GET" | "DELETE", path: string) =>
    app.inject({
      method,
      url: path,
      headers: SITE,
      cookies: { sw_session: mine },
    });

  beforeAll(async () => {
    stubEnv("DATABASE_URL", await ownDatabase(url!, "stocks_invest_test"));
    stubEnv("STOCKS_API_KEY", "service-key");
    stubEnv("AUTH_SECRET", "a-secret-that-is-long-enough-for-the-tests");
    stubEnv("AUTH_REQUIRED", "true");
    stubEnv("AGENT_APP_URL", "");
    stubEnv("SANDWORM_API_URL", "");
    stubEnv("NODE_ENV", "production");
    stubEnv("LOG_LEVEL", "silent");

    const { AppModule } = await import("../../../src/app.module");
    const { createAdapter, setUp } = await import("@/core/setup");
    const { TEST_MARKET_READER } =
      await import("@/features/market/universe/universe.types");
    const { MARKET_FETCH } =
      await import("@/infrastructure/datasource/datasource.constants");
    const { Basket } =
      await import("@/features/baskets/entities/basket.entity");
    const { PublishedFund } =
      await import("@/features/invest/entities/published-fund.entity");
    const { PrivateVault } =
      await import("@/features/invest/entities/private-vault.entity");
    const tokens = await import("@/features/auth/core/token");

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TEST_MARKET_READER)
      // No chain in a test: nothing is on the test market
      .useValue(async () => () => false)
      .overrideProvider(MARKET_FETCH)
      .useValue(marketFetch())
      .compile();
    app = module.createNestApplication<NestFastifyApplication>(
      createAdapter(),
      { logger: false }
    );
    await setUp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    mine = await tokens.signSession(ME);

    const baskets = app.get(DataSource).getRepository(Basket);
    const funds = app.get(DataSource).getRepository(PublishedFund);
    await baskets.clear();
    await funds.clear();
    const vaults = app.get(DataSource).getRepository(PrivateVault);
    await vaults.clear();
    const keep = async (
      name: string,
      ownerId: string,
      visibility: "private" | "public",
      address: string | null
    ) => {
      const id = randomUUID();
      await baskets.save({
        id,
        ownerId,
        name,
        symbol: "CHIP",
        visibility,
        weighting: "equal",
        stocks: [{ symbol: "NVDAc" }, { symbol: "AAPLc" }],
        address,
      });
      return id;
    };
    deployedId = await keep("My private one", ME, "private", at("1"));
    await keep("My draft", ME, "private", null);
    await keep("Their public one", THEM, "public", at("2"));
    await keep("Their private one", THEM, "private", at("3"));
    await funds.insert({
      address: at("4"),
      ownerId: THEM,
      strategyId: "their-strategy",
      name: "Their fund",
      symbol: "FUND",
      stocks: ["NVDAc"],
      manager: at("5"),
      block: 123,
    });
    const vault = {
      strategyId: "a-strategy",
      stocks: ["NVDAc"],
      wallet: at("5"),
      block: 456,
    };
    await vaults.insert([
      { ...vault, address: at("6"), ownerId: ME, name: "My vault" },
      { ...vault, address: at("7"), ownerId: THEM, name: "Their vault" },
    ]);
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    unstubAllEnvs();
  });

  it("is what is deployed and open to the person, their vaults, and every fund", async () => {
    const response = await call("GET", "/invest");

    expect(response.statusCode).toBe(200);
    const offers = response.json<{ name: string; strategyId?: string }[]>();
    expect(offers.map(({ name }) => name).sort()).toEqual([
      "My private one",
      "My vault",
      "Their fund",
      "Their public one",
    ]);
    // Whose strategy a fund came from is its owner's business
    const withStrategy = offers.filter(offer => offer.strategyId);
    expect(withStrategy.map(({ name }) => name)).toEqual(["My vault"]);
  });

  it("does not open another person's private basket", async () => {
    const response = await call("GET", `/invest/${at("3")}`);
    expect(response.statusCode).toBe(404);
  });

  it("does not open another person's vault", async () => {
    const response = await call("GET", `/invest/${at("7")}`);
    expect(response.statusCode).toBe(404);
  });

  it("lists the vaults' addresses for the worker, without saying whose", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/invest/vaults/addresses",
    });
    expect(response.json()).toEqual(
      expect.arrayContaining([
        { address: at("6"), block: 456 },
        { address: at("7"), block: 456 },
      ])
    );
  });

  it("lists the funds' addresses for the worker without a session", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/invest/funds/addresses",
    });
    expect(response.json()).toEqual([{ address: at("4"), block: 123 }]);
  });

  it("keeps a deployed basket from being deleted", async () => {
    const response = await call("DELETE", `/baskets/${deployedId}`);
    expect(response.statusCode).toBe(409);
  });
});
