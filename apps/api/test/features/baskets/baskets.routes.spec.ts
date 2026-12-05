import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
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

// The basket routes on the real app with a real database. Set TEST_DATABASE_URL to run it.
const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("a person's baskets", () => {
  let app: NestFastifyApplication;
  let mine: string;
  let theirs: string;

  const call = (
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    session = mine,
    body?: object
  ) =>
    app.inject({
      method,
      url: path,
      headers: SITE,
      cookies: { sw_session: session },
      payload: body,
    });

  const chips = {
    name: "Chips",
    symbol: "chip",
    visibility: "private",
    weighting: "equal",
    stocks: [{ symbol: "NVDA" }, { symbol: "AAPLc" }],
  };

  beforeAll(async () => {
    stubEnv("DATABASE_URL", await ownDatabase(url!, "stocks_baskets_test"));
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
    // Nothing here removes what it makes, so an earlier run's baskets would still be listed
    const { Basket } =
      await import("@/features/baskets/entities/basket.entity");
    await app.get(DataSource).getRepository(Basket).clear();

    mine = await tokens.signSession(ME);
    theirs = await tokens.signSession(THEM);
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    unstubAllEnvs();
  });

  it("are saved, listed, changed and deleted", async () => {
    const made = await call("POST", "/baskets", mine, chips);
    expect(made.statusCode).toBe(201);
    const { id } = made.json<{ id: string }>();
    expect(made.json()).toMatchObject({
      symbol: "CHIP",
      status: "draft",
      stockCount: 2,
      stocks: [
        { symbol: "NVDAc", share: 0.5, isBuyable: true },
        { symbol: "AAPLc", share: 0.5, isBuyable: true },
      ],
    });

    const changed = await call("PUT", `/baskets/${id}`, mine, {
      ...chips,
      visibility: "public",
      stocks: [{ symbol: "MSFT" }],
    });
    expect(changed.json()).toMatchObject({
      visibility: "public",
      stockCount: 1,
    });

    const listed = await call("GET", "/baskets");
    expect(listed.json()).toMatchObject([{ id, stockCount: 1 }]);

    expect((await call("DELETE", `/baskets/${id}`)).statusCode).toBe(200);
    expect((await call("GET", "/baskets")).json()).toEqual([]);
  });

  it("are only the owner's to see, change or delete", async () => {
    const made = await call("POST", "/baskets", mine, chips);
    const { id } = made.json<{ id: string }>();

    expect((await call("GET", "/baskets", theirs)).json()).toEqual([]);
    for (const method of ["GET", "DELETE"] as const)
      expect((await call(method, `/baskets/${id}`, theirs)).statusCode).toBe(
        404
      );
    expect(
      (await call("PUT", `/baskets/${id}`, theirs, chips)).statusCode
    ).toBe(404);
  });

  it("refuse a stock that can't be bought", async () => {
    const response = await call("POST", "/baskets", mine, {
      ...chips,
      stocks: [{ symbol: "PFE" }],
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: "These can't be bought on Base: PFE",
    });
  });

  it("say so when there is no agent to ask", async () => {
    const response = await call("POST", "/baskets/suggest", mine, {
      request: "AI stocks",
    });
    expect(response.statusCode).toBe(503);
  });
});
