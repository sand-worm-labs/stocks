import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type Address,
  decodeFunctionData,
  erc20Abi,
  type Hex,
  maxUint256,
  parseUnits,
} from "viem";

import { reportMockData } from "@/_mockdata/reports";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import {
  createStrategyService,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import { TEST_MARKET } from "@/features/strategies/trading/trade.constants";
import { confirmTrade } from "@/features/strategies/trading/wallet/confirm";
import { planRebalanceTrade } from "@/features/strategies/trading/wallet/plan-rebalance";
import {
  type ListStocks,
  type PlanRequest,
  planTrade,
  toTradeRef,
  spreadOf,
} from "@/features/strategies/trading/wallet/plan";
import { basketAbi } from "@/infrastructure/chain/stock-market.abi";
import type {
  ChainSwap,
  ChainTrade,
} from "@/infrastructure/chain/stock-market";
import { fakeChain, usdc } from "../../../support/fake-chain";
import { MemoryStore } from "../../../support/memory-store";
import { BRIEF, market } from "../../../support/pipeline-fixtures";

const ME = "0x1111111111111111111111111111111111111111";
const SOMEONE_ELSE = "0x2222222222222222222222222222222222222222";
const NOW = new Date("2026-11-30T12:00:00.000Z");
const hashOf = (n: number): Hex => `0x${String(n).padStart(64, "0")}`;

let service: StrategyService;
let counter = 0;

beforeEach(async () => {
  const store = new MemoryStore(
    join(await mkdtemp(join(tmpdir(), "wallet-")), "s.json")
  );
  service = createStrategyService({
    store,
    pipeline: createLocalPipeline(reportMockData[1]!),
    market: async () => market,
    now: () => NOW,
    random: () => `w${++counter}`,
  });
});

// The real market agrees with the test pools, at 100 a stock
const marketOf =
  ({ tokens }: ReturnType<typeof fakeChain>) =>
  async () =>
    Object.fromEntries([...tokens.keys()].map(symbol => [symbol, 100]));

const marketStocks = async () =>
  market.stocks.map(stock => ({ ...stock, series: [100, 100] }));

async function setUp() {
  const draft = await service.create("u1", BRIEF);
  await service.confirmRules("u1", draft.id);
  const record = await service.finishResearch("u1", draft.id);
  const fake = fakeChain(record.orders!.map(({ symbol }) => symbol));
  const plan = (request: PlanRequest) =>
    planTrade(
      service,
      fake.chain,
      marketOf(fake),
      "u1",
      record.id,
      request,
      NOW,
      marketStocks
    );
  const confirm = (hash: Hex, isClosing?: boolean) =>
    confirmTrade(service, fake.chain, "u1", record.id, { hash, isClosing });
  const spendable = record.orders!.reduce((sum, { spend }) => sum + spend, 0);
  return { ...fake, record, id: record.id, plan, confirm, spendable };
}

// A plan for a strategy as given, with the rules a test put on it
const planAs = (
  record: Awaited<ReturnType<typeof setUp>>["record"],
  request: PlanRequest,
  listed: ListStocks = marketStocks
) => {
  const fake = fakeChain(record.orders!.map(({ symbol }) => symbol));
  return planTrade(
    { ...service, getOwned: async () => record },
    fake.chain,
    marketOf(fake),
    "u1",
    record.id,
    request,
    NOW,
    listed
  );
};

// What the chain would say the planned trade did: each leg swapped at its quote
function mined(
  planned: Awaited<ReturnType<typeof planTrade>>,
  id: string,
  tokens: Map<string, Address>,
  trader = ME
): ChainTrade {
  const swaps = planned.legs.map((leg): ChainSwap => ({
    side: leg.side,
    trader: trader as Address,
    ref: toTradeRef(id),
    token: tokens.get(leg.symbol)!,
    usdc: parseUnits(leg.usdc.toFixed(6), 6),
    units: parseUnits(leg.units.toFixed(8), 8),
  }));
  return { swaps, at: NOW };
}

async function bought(amount = 100) {
  const context = await setUp();
  const planned = await context.plan({ action: "buy", wallet: ME, amount });
  context.trades.set(hashOf(1), mined(planned, context.id, context.tokens));
  await context.confirm(hashOf(1));
  const record = await service.getOwned("u1", context.id);
  // The wallet now holds what was bought
  for (const { symbol, units } of record.holdings)
    context.balances.set(
      context.tokens.get(symbol)!,
      parseUnits(units.toFixed(8), 8)
    );
  return { ...context, record };
}

describe("planning a purchase from a wallet", () => {
  it("asks for leave to spend the USDC, then buys every stock of the plan in one call, marked with the strategy", async () => {
    const { plan, id } = await setUp();
    const planned = await plan({ action: "buy", wallet: ME, amount: 100 });

    expect(planned.calls.map(({ to }) => to)).toEqual([
      TEST_MARKET.usdc,
      TEST_MARKET.basket,
    ]);
    expect(
      decodeFunctionData({ abi: erc20Abi, data: planned.calls[0]!.data }).args
    ).toEqual([expect.any(String), maxUint256]);
    const buy = decodeFunctionData({
      abi: basketAbi,
      data: planned.calls[1]!.data,
    });
    const [ref, legs] = buy.args as unknown as [
      Hex,
      { amountIn: bigint; minOut: bigint }[],
    ];
    expect(buy.functionName).toBe("buy");
    expect(ref).toBe(toTradeRef(id));
    expect(
      Number(legs.reduce((sum, { amountIn }) => sum + amountIn, 0n))
    ).toBeCloseTo(Number(usdc(100)), -2);
    expect(legs.every(({ minOut }) => minOut > 0n)).toBe(true);
  });

  it("says there is nothing lined up to buy, not that the plan spends nothing, when a ready strategy has no orders", async () => {
    const { record, chain, tokens } = await setUp();
    const marketPrices = async () =>
      Object.fromEntries([...tokens.keys()].map(symbol => [symbol, 100]));
    await expect(
      planTrade(
        {
          ...service,
          getOwned: async () => ({ ...record, orders: undefined }),
        },
        chain,
        marketPrices,
        "u1",
        record.id,
        { action: "buy", wallet: ME, amount: 100 },
        NOW,
        marketStocks
      )
    ).rejects.toThrow(/no stocks lined up/);
  });

  it("asks for no leave it already has", async () => {
    const { plan, allowances } = await setUp();
    allowances.set(TEST_MARKET.usdc, maxUint256);
    expect(
      (await plan({ action: "buy", wallet: ME, amount: 100 })).calls
    ).toHaveLength(1);
  });

  it("is refused when the wallet is short, when it is past the plan, or when a stock has no market", async () => {
    const { plan, balances, spendable, chain, id } = await setUp();
    await expect(
      plan({ action: "buy", wallet: ME, amount: spendable + 1 })
    ).rejects.toThrow(/budget is/);
    balances.set(TEST_MARKET.usdc, usdc(5));
    await expect(
      plan({ action: "buy", wallet: ME, amount: 100 })
    ).rejects.toThrow(/holds 5\.00 test USDC/);
    const empty = { ...chain, tokens: async () => new Map<string, Address>() };
    await expect(
      planTrade(
        service,
        empty,
        async () => ({}),
        "u1",
        id,
        { action: "buy", wallet: ME, amount: 100 },
        NOW
      )
    ).rejects.toThrow(/There is no/);
  });

  it("is refused when a test pool is far from what the stock really trades at, as after a split the pool missed", async () => {
    const { chain, id, tokens } = await setUp();
    const eightTimes = async () =>
      Object.fromEntries([...tokens.keys()].map(symbol => [symbol, 800]));
    await expect(
      planTrade(
        service,
        chain,
        eightTimes,
        "u1",
        id,
        { action: "buy", wallet: ME, amount: 100 },
        NOW
      )
    ).rejects.toThrow(
      /test pool is priced at 100\.00 USDC, but the stock trades at 800\.00/
    );
    const unknown = async () => ({});
    await expect(
      planTrade(
        service,
        chain,
        unknown,
        "u1",
        id,
        { action: "buy", wallet: ME, amount: 100 },
        NOW
      )
    ).rejects.toThrow(/real market price of .* couldn't be read/);
  });

  it("never refuses a sale for the pool's price", async () => {
    const { chain, id } = await bought();
    const far = async () => ({});
    await expect(
      planTrade(
        service,
        chain,
        far,
        "u1",
        id,
        { action: "sell", wallet: ME },
        NOW
      )
    ).resolves.toMatchObject({ legs: expect.any(Array) });
  });

  it("offers the vault on a day the strategy's trading days don't allow, while a sale is never held back", async () => {
    const { chain, id, tokens } = await bought();
    const record = await service.getOwned("u1", id);
    record.rules.push({ type: "schedule", every: "week", weekdays: [1] });
    const live = { ...service, getOwned: async () => record };
    const tuesday = new Date("2026-12-01T12:00:00.000Z");
    const asked = (request: PlanRequest) =>
      planTrade(
        live,
        chain,
        marketOf({ tokens } as ReturnType<typeof fakeChain>),
        "u1",
        id,
        request,
        tuesday,
        marketStocks
      );

    await expect(
      asked({ action: "buy", wallet: ME, amount: 10 })
    ).rejects.toMatchObject({
      code: "waits-for-rules",
      message: expect.stringMatching(/only buys every Monday.*Mon 7 Dec/),
    });
    await expect(asked({ action: "sell", wallet: ME })).resolves.toMatchObject({
      legs: expect.any(Array),
    });
  });

  it("asks before buying from a pool thinner than the rule allows, and buys when the person says yes", async () => {
    const { record } = await setUp();
    record.rules = [{ type: "min-liquidity", amount: 1e12 }];
    const buy = { action: "buy", wallet: ME, amount: 100 } as const;

    await expect(planAs(record, buy)).rejects.toMatchObject({
      code: "thin-pool",
      message: expect.stringMatching(/pool holds/),
    });
    await expect(
      planAs(record, { ...buy, buyThinPool: true })
    ).resolves.toMatchObject({ legs: expect.any(Array) });
  });

  it("offers to wait in the vault for a rule that may allow the buy later", async () => {
    const { record } = await setUp();
    record.rules = [{ type: "buy-dip", fall: 0.1, days: 5 }];

    await expect(
      planAs(record, { action: "buy", wallet: ME, amount: 100 })
    ).rejects.toMatchObject({
      code: "waits-for-rules",
      message: expect.stringMatching(/doesn't allow this buy yet/),
    });
  });

  it("asks for the prices of the stocks it buys, and offers the vault when they can't be read", async () => {
    const { record } = await setUp();
    record.rules = [{ type: "buy-dip", fall: 0.1, days: 21 }];
    const asked: string[][] = [];
    const unpriced: ListStocks = async symbols => {
      asked.push(symbols);
      return market.stocks;
    };

    await expect(
      planAs(record, { action: "buy", wallet: ME, amount: 100 }, unpriced)
    ).rejects.toMatchObject({
      code: "waits-for-rules",
      message: expect.stringMatching(
        /couldn't check your rule just now.*recent prices couldn't be read/
      ),
    });
    const bought = record.orders!.map(({ symbol }) => symbol);
    expect(asked[0]?.sort()).toEqual([...bought].sort());
  });

  it("still refuses outright a buy a rule never allows, even beside one it could wait for", async () => {
    const { record } = await setUp();
    record.rules = [
      { type: "buy-dip", fall: 0.1, days: 5 },
      { type: "max-per-buy", amount: 10 },
    ];

    await expect(
      planAs(record, { action: "buy", wallet: ME, amount: 100 })
    ).rejects.toThrow(/doesn't allow this buy: /);
  });

  it("keeps every other rule when the person accepts a thin pool", async () => {
    const { record } = await setUp();
    record.rules = [
      { type: "min-liquidity", amount: 1e12 },
      { type: "max-per-buy", amount: 10 },
    ];

    await expect(
      planAs(record, {
        action: "buy",
        wallet: ME,
        amount: 100,
        buyThinPool: true,
      })
    ).rejects.toThrow(/doesn't allow this buy/);
  });

  it("asks before buying a stock that has no pool on Base, with or without a liquidity rule", async () => {
    const { record, tokens, chain, id } = await setUp();
    const testOnly = async () =>
      (await marketStocks()).map(stock => ({
        ...stock,
        liquidity: undefined,
        isTestOnly: true,
      }));
    const buy = (buyThinPool?: boolean) =>
      planTrade(
        { ...service, getOwned: async () => record },
        chain,
        marketOf({ tokens } as ReturnType<typeof fakeChain>),
        "u1",
        id,
        { action: "buy", wallet: ME, amount: 100, buyThinPool },
        NOW,
        testOnly
      );

    await expect(buy()).rejects.toMatchObject({
      code: "thin-pool",
      message: expect.stringMatching(/No pool on Base/),
    });
    await expect(buy(true)).resolves.toMatchObject({
      legs: expect.any(Array),
    });
  });

  it("never lets a buy fill above a limit price", async () => {
    const { plan, record } = await setUp();
    const symbol = record.orders![0]!.symbol;

    // The pool says 100, but the fee makes what is really paid a little more
    record.rules.push({ type: "limit-buy", symbol, price: 100 });
    await service.getOwned("u1", record.id);
    await expect(
      planAs(record, { action: "buy", wallet: ME, amount: 100 })
    ).rejects.toThrow(/or less.*100\.0\d now/);

    record.rules = [{ type: "limit-buy", symbol, price: 100.5 }];
    const planned = await planAs(record, {
      action: "buy",
      wallet: ME,
      amount: 100,
    });
    const leg = planned.legs.find(one => one.symbol === symbol)!;
    // The least the chain may hand over keeps the price at the limit, whatever the slippage allowed
    expect(leg.usdc / leg.minimum).toBeLessThanOrEqual(100.5 + 1e-4);
  });

  it("records nothing by itself", async () => {
    const { plan, id } = await setUp();
    await plan({ action: "buy", wallet: ME, amount: 100 });
    expect(await service.getOwned("u1", id)).toMatchObject({
      status: "draft",
      holdings: [],
    });
  });
});

describe("recording a trade the wallet made", () => {
  it("starts the strategy with what the chain says was bought, and keeps no cash", async () => {
    const { record } = await bought(100);
    expect(record).toMatchObject({
      status: "live",
      cash: 0,
      funding: { mode: "live", from: ME, chainId: 84532 },
    });
    expect(record.funding!.amount).toBeCloseTo(100, 4);
    expect(record.holdings.length).toBeGreaterThan(1);
    expect(record.ledger![0]).toMatchObject({
      kind: "deposit",
      txHash: hashOf(1),
    });
    expect(record.events.at(-1)).toMatchObject({ kind: "live" });
  });

  it("records a transaction once, however often it is told of it", async () => {
    const { confirm, id, record } = await bought();
    await confirm(hashOf(1));
    await confirm(hashOf(1));
    expect((await service.getOwned("u1", id)).ledger).toHaveLength(
      record.ledger!.length
    );
  });

  it("is refused for a failed transaction, or one made for another strategy", async () => {
    const { plan, confirm, trades, tokens, id } = await setUp();
    trades.set(hashOf(2), undefined);
    await expect(confirm(hashOf(2))).rejects.toThrow(/failed on the chain/);
    const planned = await plan({ action: "buy", wallet: ME, amount: 100 });
    trades.set(hashOf(3), mined(planned, "another-strategy", tokens));
    await expect(confirm(hashOf(3))).rejects.toThrow(
      /no trade for this strategy/
    );
    expect((await service.getOwned("u1", id)).status).toBe("draft");
  });

  it("is not someone else's to record", async () => {
    const { chain, id } = await setUp();
    await expect(
      confirmTrade(service, chain, "u2", id, { hash: hashOf(1) })
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("trading a strategy bought from a wallet", () => {
  it("adds to it from the same wallet only", async () => {
    const { plan, confirm, trades, tokens, id, record } = await bought();
    await expect(
      plan({ action: "buy", wallet: SOMEONE_ELSE, amount: 20 })
    ).rejects.toThrow(/Connect that wallet/);

    const planned = await plan({ action: "buy", wallet: ME, amount: 20 });
    trades.set(hashOf(4), mined(planned, id, tokens));
    await confirm(hashOf(4));
    const after = await service.getOwned("u1", id);
    expect(after.funding!.amount).toBeGreaterThan(record.funding!.amount);
    expect(after.cash).toBe(0);
  });

  it("is refused more money than the budget has room for", async () => {
    const { plan, record } = await bought();
    const room = record.budget - 100;

    await expect(
      plan({ action: "buy", wallet: ME, amount: room + 1 })
    ).rejects.toThrow(/Budget 500 USDC.*already is/);
    await expect(
      plan({ action: "buy", wallet: ME, amount: room - 1 })
    ).resolves.toMatchObject({ legs: expect.any(Array) });
  });

  it("spreads more money as the strategy is spread, passing over a stock that has grown past the cap", () => {
    const valued = [
      { symbol: "A", value: 60 },
      { symbol: "B", value: 20 },
      { symbol: "C", value: 20 },
    ];
    expect(spreadOf(valued, 10, 0.5)).toEqual([
      { symbol: "B", spend: 5 },
      { symbol: "C", spend: 5 },
    ]);
    // Every stock past it: the mix is kept
    expect(spreadOf(valued, 10, 0.1).map(({ spend }) => spend)).toEqual([
      6, 2, 2,
    ]);
  });

  it("won't buy one stock past the cap", async () => {
    const { plan, record } = await bought();
    const symbol = record.holdings[0]!.symbol;
    await expect(
      plan({ action: "buy", wallet: ME, amount: 500, symbols: [symbol] })
    ).rejects.toThrow(/cap/);
  });

  it("sells a share of one stock, and the USDC goes straight back", async () => {
    const { plan, confirm, trades, tokens, id, record } = await bought();
    const [first] = record.holdings;
    const planned = await plan({
      action: "sell",
      wallet: ME,
      symbols: [first!.symbol],
      share: 0.5,
    });
    expect(planned.calls.map(({ to }) => to)).toEqual([
      tokens.get(first!.symbol),
      TEST_MARKET.basket,
    ]);

    trades.set(hashOf(5), mined(planned, id, tokens));
    await confirm(hashOf(5));
    const after = await service.getOwned("u1", id);
    expect(
      after.holdings.find(({ symbol }) => symbol === first!.symbol)!.units
    ).toBeCloseTo(first!.units / 2, 6);
    expect(after.ledger!.at(-1)).toMatchObject({ kind: "withdraw" });
    expect(after.cash).toBe(0);
  });

  it("sells about the amount asked for, across what it holds", async () => {
    const { plan } = await bought(100);
    const planned = await plan({ action: "sell", wallet: ME, amount: 40 });
    expect(planned.total).toBeCloseTo(40, 0);
  });

  it("won't sell more than the wallet still holds", async () => {
    const { plan, balances, tokens, record } = await bought();
    balances.set(tokens.get(record.holdings[0]!.symbol)!, 0n);
    await expect(plan({ action: "sell", wallet: ME })).rejects.toThrow(
      /Your wallet holds 0/
    );
  });

  it("is closed by selling all of it", async () => {
    const { plan, confirm, trades, tokens, id } = await bought();
    await expect(service.close("u1", id)).rejects.toThrow(
      /trades from your wallet/
    );
    const planned = await plan({ action: "close", wallet: ME });
    trades.set(hashOf(6), mined(planned, id, tokens));
    expect(await confirm(hashOf(6), true)).toEqual({ status: "closed" });
    expect((await service.getOwned("u1", id)).holdings).toEqual([]);
    await expect(
      plan({ action: "buy", wallet: ME, amount: 10 })
    ).rejects.toThrow(/closed/);
  });

  it("leaves a simulated strategy alone", async () => {
    const { plan, id, spendable } = await setUp();
    await service.goLive("u1", id, spendable, { mode: "testnet" });
    await expect(
      plan({ action: "buy", wallet: ME, amount: 10 })
    ).rejects.toThrow(/simulated/);
    await expect(plan({ action: "sell", wallet: ME })).rejects.toThrow(
      /simulated/
    );
  });
});

describe("putting a strategy bought from a wallet back where its rules want it", () => {
  // One stock has grown to three times what it was, so it is far past its band and the others are under theirs
  async function grown() {
    const context = await bought(400);
    const [first, ...others] = context.record.holdings;
    const record = {
      ...context.record,
      ledger: context.record.ledger!.map(line =>
        line.symbol === first!.symbol
          ? { ...line, units: (line.units ?? 0) * 3 }
          : line
      ),
    };
    context.balances.set(
      context.tokens.get(first!.symbol)!,
      parseUnits((first!.units * 3).toFixed(8), 8)
    );
    const rebalance = (request: { slippageBps?: number } = {}) =>
      planRebalanceTrade(
        { ...service, getOwned: async () => record },
        context.chain,
        marketOf(context),
        "u1",
        context.id,
        { action: "rebalance", wallet: ME, ...request },
        NOW,
        marketStocks
      );
    return { ...context, record, first: first!.symbol, others, rebalance };
  }

  it("sells what has grown past its band and spends the proceeds on what is under, as two trades in one plan", async () => {
    const { rebalance, first, others } = await grown();
    const planned = await rebalance();

    const sold = planned.legs.filter(({ side }) => side === "sell");
    const bought = planned.legs.filter(({ side }) => side === "buy");
    expect(sold.map(({ symbol }) => symbol)).toEqual([first]);
    expect(bought.map(({ symbol }) => symbol).sort()).toEqual(
      others.map(({ symbol }) => symbol).sort()
    );
    // The purchase never spends more than the sale is sure to bring in
    const sure = sold.reduce((sum, { minimum }) => sum + minimum, 0);
    expect(bought.reduce((sum, { usdc }) => sum + usdc, 0)).toBeLessThanOrEqual(
      sure
    );
    const trades = planned.calls.filter(call => call.isTrade);
    expect(trades.map(({ label }) => label)).toEqual([
      "Sell what is over",
      "Buy what is under",
    ]);
    expect(planned.calls.at(-1)).toEqual(trades[1]);
  });

  it("is refused when every stock is inside its band and its cap", async () => {
    const { plan, record, chain, tokens, id } = await bought(400);
    // Without the cap, which the four stocks of this plan are past from the start
    const uncapped = {
      ...record,
      rules: record.rules.filter(({ type }) => type !== RULE_TYPE.maxWeight),
    };
    await expect(
      planRebalanceTrade(
        { ...service, getOwned: async () => uncapped },
        chain,
        async () =>
          Object.fromEntries([...tokens.keys()].map(symbol => [symbol, 100])),
        "u1",
        id,
        { action: "rebalance", wallet: ME },
        NOW,
        marketStocks
      )
    ).rejects.toThrow(/nothing to put back/);
    expect(plan).toBeDefined();
  });

  it("leaves a simulated strategy alone", async () => {
    const { plan, id, spendable, chain, tokens } = await setUp();
    await service.goLive("u1", id, spendable, { mode: "testnet" });
    await expect(
      planRebalanceTrade(
        service,
        chain,
        async () =>
          Object.fromEntries([...tokens.keys()].map(symbol => [symbol, 100])),
        "u1",
        id,
        { action: "rebalance", wallet: ME },
        NOW,
        marketStocks
      )
    ).rejects.toThrow(/trades from your wallet/);
    expect(plan).toBeDefined();
  });
});
