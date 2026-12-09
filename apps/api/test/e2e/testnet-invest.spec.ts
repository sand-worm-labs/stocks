import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import {
  type Address,
  encodeDeployData,
  encodeFunctionData,
  type Hex,
  parseAbi,
  parseEther,
} from "viem";
import type { PrivateKeyAccount } from "viem/accounts";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import type { Basket } from "@/features/baskets/entities/basket.entity";
import {
  confirmBasketDeploy,
  planBasketDeploy,
} from "@/features/invest/deploy-basket";
import {
  INVEST_MARKET,
  OFFER_KIND,
  type OfferKind,
} from "@/features/invest/invest.constants";
import type { InvestRequest } from "@/features/invest/invest.schema";
import { planInvestment } from "@/features/invest/plan-investment";
import { planVault } from "@/features/invest/private-vault";
import { planFund } from "@/features/invest/publish-fund";
import { confirmMade } from "@/features/invest/make-through-maker";
import { needsSignals } from "@/features/invest/vault-signals";
import {
  setupsOf,
  vaultMoreRules,
  vaultRules,
} from "@/features/invest/vault-terms";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import { getToday } from "@/features/strategies/rules/trading-days";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { TEST_MARKET } from "@/features/strategies/trading/trade.constants";
import {
  indexBasketAbi,
  strategyFundAbi,
  strategyVaultAbi,
} from "@/infrastructure/chain/invest.abi";
import { STRATEGY_VAULT_BYTECODE } from "@/infrastructure/chain/strategy-vault.bytecode";

import {
  allow,
  balanceOf,
  call,
  chain,
  client,
  keeperApi,
  keeperKey,
  keyFrom,
  movePrice,
  note,
  OUT,
  poolOf,
  priceOf,
  send,
  waitForCode,
  tokenOf,
} from "./support/testnet";
import { until, wireReactive } from "./support/reactive";

// Every way money can be put in, and every kind of rule, on Base Sepolia, through the app's own planners and the real keeper. It sends
// real test transactions and takes a while: TESTNET_E2E=1 E2E_PERSON_KEY=0x... pnpm test testnet-invest
const isAsked = process.env.TESTNET_E2E === "1";

const A_STOCK = "KSSc";
const B_STOCK = "LYFTc";
const STOCKS = [A_STOCK, B_STOCK];
const USDC = (amount: number) => BigInt(Math.round(amount * 1e6));

(isAsked ? describe : describe.skip)("investing on Base Sepolia", () => {
  jest.setTimeout(900_000);

  let keeper: PrivateKeyAccount;
  // Makes the strategies' contracts
  let person: PrivateKeyAccount;
  // Someone else, who invests in what the first person published
  let other: PrivateKeyAccount;
  let tokens: Record<string, Address>;
  const api = keeperApi();

  beforeAll(async () => {
    if (!isAsked) return;
    mkdirSync(OUT, { recursive: true });
    copyFileSync(
      join(
        __dirname,
        "../../../market-maker/deployments/base-sepolia/investing.json"
      ),
      join(OUT, "investing.json")
    );
    keeper = keeperKey();
    person = keyFrom("E2E_PERSON_KEY");
    other = privateKeyToAccount(generatePrivateKey());
    tokens = {
      [A_STOCK]: await tokenOf(A_STOCK),
      [B_STOCK]: await tokenOf(B_STOCK),
    };
    await api.start();
  });

  afterAll(() => {
    if (isAsked) api.stop();
  });

  const record = (rules: RuleSpec[], budget = 100) =>
    ({
      id: "e2e-strategy",
      name: "E2E",
      status: "draft",
      budget,
      orders: STOCKS.map(symbol => ({
        symbol,
        spend: budget / STOCKS.length,
        receive: 1,
        impact: 0,
      })),
      rules,
    }) as unknown as StrategyRecord;

  const rulesFrom = (list: RuleSpec[]) =>
    [{ type: "budget", amount: 200 }, ...list] as RuleSpec[];

  async function makeVault(rules: RuleSpec[], label: string) {
    const plan = await planVault(
      client,
      chain,
      INVEST_MARKET,
      record(rules),
      person.address
    );
    expect(plan.notCarried).toEqual([]);
    const planned = plan.calls[0]!;
    const { hash, receipt } = await send(person, planned, label);
    const address = await confirmMade(client, planned, person.address, hash);
    const block = Number(receipt.blockNumber);
    api.vaults.push({ address, block, stocks: STOCKS, rules });
    note(`vault ${label}: ${address}`);
    await waitForCode(address);
    if (needsSignals(rules))
      await wireReactive({
        owner: person,
        vault: address,
        sender: keeper.address,
      });
    return address;
  }

  async function act(
    kind: OfferKind,
    address: Address,
    from: PrivateKeyAccount,
    request: Record<string, unknown>,
    stockCount = STOCKS.length
  ) {
    const plan = await planInvestment(
      client,
      chain,
      { kind, address, stockCount },
      { ...request, wallet: from.address } as InvestRequest
    );
    for (const step of plan.calls) {
      const to = (step as { to: Address }).to;
      await send(from, { to, data: step.data }, `${step.label} (${address})`);
    }
  }

  const invest = (vault: Address, amount: number) =>
    act(OFFER_KIND.vault, vault, person, { action: "invest", amount });

  const held = async (vault: Address) => {
    const a = await balanceOf(tokens[A_STOCK]!, vault);
    const b = await balanceOf(tokens[B_STOCK]!, vault);
    return { a, b, usdc: await balanceOf(TEST_MARKET.usdc, vault) };
  };

  const empty = (vault: Address) =>
    act(OFFER_KIND.vault, vault, person, { action: "leave", share: 1 });

  const read = <T>(
    vault: Address,
    functionName: string,
    args: unknown[] = []
  ) =>
    client.readContract({
      address: vault,
      abi: strategyVaultAbi,
      // The names read here are all views of the vault
      functionName: functionName as "rules",
      args: args as never,
    }) as Promise<T>;

  // Whether the vault holds a yes for a signal of the first stock
  const isYes = async (vault: Address, code: number) => {
    const [, , held] = await client.readContract({
      address: vault,
      abi: parseAbi([
        "function signalOf(address, uint8) view returns (uint64, uint64, bool, bool)",
      ]),
      functionName: "signalOf",
      args: [tokens[A_STOCK]!, code],
    });
    return held;
  };

  // Only the vaults of the step being tested are worked on, so one pass stays short
  const only = (...vaults: Address[]) => {
    for (const listed of [...api.vaults])
      if (!vaults.includes(listed.address as Address))
        api.vaults.splice(api.vaults.indexOf(listed), 1);
  };

  it("gives the two people test ETH and test USDC", async () => {
    const eth = await client.getBalance({ address: person.address });
    if (eth < parseEther("0.004"))
      await send(
        keeper,
        { to: person.address, value: parseEther("0.006") },
        "gas to person"
      );
    await send(
      keeper,
      { to: other.address, value: parseEther("0.002") },
      "gas to other"
    );
    for (const [who, amount] of [
      [person, 2_000],
      [other, 200],
    ] as const)
      await call(
        keeper,
        TEST_MARKET.usdc,
        "mint",
        [who.address, USDC(amount)],
        "test usdc"
      );
    note(`person ${person.address}, other ${other.address}`);
  });

  it("buy rules: per-buy cap, approval, limit price, signal, invested cap", async () => {
    only();
    const bPrice = await priceOf(tokens[B_STOCK]!);
    const rules = rulesFrom([
      { type: "max-weight", limit: 0.6 },
      { type: "min-liquidity", amount: 5_000 },
      { type: "approval" },
      { type: "max-per-buy", amount: 60 },
      { type: "max-invested", amount: 50 },
      { type: "limit-buy", symbol: B_STOCK, price: bPrice * 0.97 },
      {
        type: "buy-when",
        condition: {
          left: { symbol: A_STOCK, indicator: { kind: "price" } },
          op: ">",
          right: { value: 100 },
        },
      },
    ]);
    api.setSeries(A_STOCK, [200, 200]);
    api.setSeries(B_STOCK, [10, 10]);
    const vault = await makeVault(rules, "buy-rules");

    await expect(invest(vault, 70)).rejects.toThrow("at most 60");
    await invest(vault, 40);
    await api.keep();
    await until("the buy signal arrives", () => isYes(vault, 1));
    expect((await held(vault)).a).toBe(0n);

    await act(OFFER_KIND.vault, vault, person, {
      action: "approve",
      amount: 40,
    });
    await api.keep();
    const first = await held(vault);
    expect(first.a).toBeGreaterThan(0n);
    // Its price is above the limit
    expect(first.b).toBe(0n);

    await movePrice(keeper, tokens[B_STOCK]!, 0.95);
    await api.keep();
    expect((await held(vault)).b).toBeGreaterThan(0n);

    // The condition turns false: new money waits
    api.setSeries(A_STOCK, [50, 50]);
    await invest(vault, 20);
    await act(OFFER_KIND.vault, vault, person, {
      action: "approve",
      amount: 20,
    });
    const before = await held(vault);
    await api.keep();
    await until("the no arrives", async () => !(await isYes(vault, 1)));
    expect((await held(vault)).usdc).toBe(before.usdc);

    // True again: it buys only up to the cap on what is invested
    api.setSeries(A_STOCK, [200, 200]);
    await api.keep();
    await until("the yes arrives", () => isYes(vault, 1));
    await api.keep();
    const after = await held(vault);
    expect(after.usdc).toBeGreaterThanOrEqual(USDC(10) - 1n);
    expect(after.usdc).toBeLessThan(before.usdc);

    await movePrice(keeper, tokens[B_STOCK]!, 1 / 0.95);
    await empty(vault);
    expect(await held(vault)).toEqual({ a: 0n, b: 0n, usdc: 0n });
  });

  it("schedule: buys on its day, and waits on any other", async () => {
    only();
    const { timestamp } = await client.getBlock();
    const today = new Date(
      `${getToday(new Date(Number(timestamp) * 1000))}T00:00:00Z`
    );
    const weekday = ((today.getUTCDay() + 6) % 7) + 1;
    const weekly = (day: number) =>
      rulesFrom([{ type: "schedule", every: "week", weekdays: [day] }]);

    const onDay = await makeVault(weekly(weekday), "schedule-today");
    const offDay = await makeVault(
      weekly((weekday % 7) + 1),
      "schedule-tomorrow"
    );
    expect(await read(onDay, "isBuyingDay")).toBe(true);
    expect(await read(offDay, "isBuyingDay")).toBe(false);
    await invest(onDay, 10);
    await invest(offDay, 10);
    await api.keep();
    expect((await held(onDay)).a).toBeGreaterThan(0n);
    expect((await held(offDay)).a).toBe(0n);
    expect((await held(offDay)).usdc).toBe(USDC(10));
    await empty(onDay);
    await empty(offDay);
  });

  it("stop loss and take profit sell, each its own stock", async () => {
    only();
    const vault = await makeVault(
      rulesFrom([
        { type: "stop-loss", limit: 0.05 },
        { type: "take-profit", limit: 0.07 },
      ]),
      "stop-and-profit"
    );
    await invest(vault, 20);
    await api.keep();
    expect((await held(vault)).a).toBeGreaterThan(0n);
    await api.keep();
    expect((await held(vault)).a).toBeGreaterThan(0n);

    await movePrice(keeper, tokens[A_STOCK]!, 0.92);
    await movePrice(keeper, tokens[B_STOCK]!, 1.1);
    await api.keep();
    const after = await held(vault);
    expect(after.a).toBe(0n);
    expect(after.b).toBe(0n);
    expect(after.usdc).toBeGreaterThan(USDC(19));
    await movePrice(keeper, tokens[A_STOCK]!, 1 / 0.92);
    await movePrice(keeper, tokens[B_STOCK]!, 1 / 1.1);
    await empty(vault);
  });

  it("trailing stop and least holding time", async () => {
    only();
    const vault = await makeVault(
      rulesFrom([
        { type: "trailing-stop", limit: 0.05 },
        { type: "take-profit", limit: 0.03 },
        { type: "min-hold", days: 30 },
      ]),
      "trailing-and-hold"
    );
    await invest(vault, 20);
    await api.keep();
    await movePrice(keeper, tokens[A_STOCK]!, 1.07);
    await api.keep();
    // Profit is due, but it has not been held long enough
    expect((await held(vault)).a).toBeGreaterThan(0n);

    await movePrice(keeper, tokens[A_STOCK]!, 0.93);
    await api.keep();
    const after = await held(vault);
    // A stop does not wait
    expect(after.a).toBe(0n);
    expect(after.b).toBeGreaterThan(0n);
    await movePrice(keeper, tokens[A_STOCK]!, 1 / (1.07 * 0.93));
    await empty(vault);
  });

  it("limit sell: sells the named stock at its price", async () => {
    only();
    const price = await priceOf(tokens[A_STOCK]!);
    const vault = await makeVault(
      rulesFrom([{ type: "limit-sell", symbol: A_STOCK, price: price * 1.04 }]),
      "limit-sell"
    );
    await invest(vault, 20);
    await api.keep();
    await movePrice(keeper, tokens[A_STOCK]!, 1.06);
    await api.keep();
    const after = await held(vault);
    expect(after.a).toBe(0n);
    expect(after.b).toBeGreaterThan(0n);
    await movePrice(keeper, tokens[A_STOCK]!, 1 / 1.06);
    await empty(vault);
  });

  it("sell by: sells everything once the time comes, and buys no more", async () => {
    only();
    const rules = rulesFrom([{ type: "sell-by", date: "2030-01-01" }]);
    const { timestamp } = await client.getBlock();
    // The rule is a date; to see it fire the contract is given a moment a few minutes from now instead
    const more = {
      ...vaultMoreRules(rules, STOCKS),
      sellAfter: timestamp + 150n,
    };
    const setups = await setupsOf(client, chain, INVEST_MARKET, STOCKS);
    const data = encodeDeployData({
      abi: strategyVaultAbi,
      bytecode: STRATEGY_VAULT_BYTECODE,
      args: [
        person.address,
        INVEST_MARKET.callbackProxy,
        TEST_MARKET.usdc,
        INVEST_MARKET.keeper,
        vaultRules(rules, STOCKS.length),
        setups,
        more,
      ],
    });
    const { receipt } = await send(person, { data }, "sell-by");
    const address = receipt.contractAddress!;
    const block = Number(receipt.blockNumber);
    api.vaults.push({ address, block, stocks: STOCKS, rules });
    note(`vault sell-by: ${address}`);
    await invest(address, 20);
    await api.keep();
    expect((await held(address)).a).toBeGreaterThan(0n);

    while ((await client.getBlock()).timestamp <= more.sellAfter)
      await new Promise(done => setTimeout(done, 10_000));
    await api.keep();
    expect((await held(address)).a).toBe(0n);
    expect((await held(address)).b).toBe(0n);
    await invest(address, 5);
    await api.keep();
    expect((await held(address)).a).toBe(0n);
    await empty(address);
  });

  it("sell when and sell on fall: sent through Reactive, the vault sells", async () => {
    only();
    api.setSeries(A_STOCK, [200, 200]);
    api.setSeries(B_STOCK, [100, 100]);
    const whenVault = await makeVault(
      rulesFrom([
        {
          type: "sell-when",
          condition: {
            left: { symbol: A_STOCK, indicator: { kind: "price" } },
            op: "<",
            right: { value: 100 },
          },
        },
      ]),
      "sell-when"
    );
    const fallVault = await makeVault(
      rulesFrom([{ type: "sell-on-fall", fall: 0.1, days: 1, share: 0.5 }]),
      "sell-on-fall"
    );
    await invest(whenVault, 20);
    await invest(fallVault, 20);
    await until("the deposits are bought", async () => {
      const [when, fall] = await Promise.all([
        held(whenVault),
        held(fallVault),
      ]);
      return when.a > 0n && when.b > 0n && fall.a > 0n && fall.b > 0n;
    });
    const bought = await held(fallVault);
    expect((await held(whenVault)).a).toBeGreaterThan(0n);

    api.setSeries(A_STOCK, [200, 50]);
    api.setSeries(B_STOCK, [100, 85]);
    await api.keep();
    await until("both sales are made", async () => {
      const [when, fall] = await Promise.all([
        held(whenVault),
        held(fallVault),
      ]);
      return when.a === 0n && when.b === 0n && fall.b < bought.b;
    });
    expect((await held(whenVault)).a).toBe(0n);
    expect((await held(whenVault)).b).toBe(0n);
    const halved = await held(fallVault);
    expect(halved.b).toBe(bought.b - bought.b / 2n);
    // Still fallen: the same fall is not sold twice
    await api.keep();
    expect((await held(fallVault)).b).toBe(halved.b);
    await empty(whenVault);
    await empty(fallVault);
  });

  it("portfolio stop: sells everything and pauses buying", async () => {
    only();
    const vault = await makeVault(
      rulesFrom([{ type: "portfolio-stop", limit: 0.05, pause: 5 }]),
      "portfolio-stop"
    );
    await invest(vault, 20);
    await api.keep();
    await movePrice(keeper, tokens[A_STOCK]!, 0.92);
    await movePrice(keeper, tokens[B_STOCK]!, 0.92);
    await api.keep();
    const after = await held(vault);
    expect(after.a).toBe(0n);
    expect(after.b).toBe(0n);
    await invest(vault, 5);
    await api.keep();
    expect((await held(vault)).a).toBe(0n);
    await movePrice(keeper, tokens[A_STOCK]!, 1 / 0.92);
    await movePrice(keeper, tokens[B_STOCK]!, 1 / 0.92);
    await empty(vault);
  });

  it("a published strategy: another person invests and leaves", async () => {
    only();
    const rules = rulesFrom([
      { type: "stop-loss", limit: 0.2 },
      { type: "approval" },
    ]);
    const plan = await planFund(client, chain, INVEST_MARKET, record(rules), {
      symbol: "E2EF",
      wallet: person.address,
    });
    expect(plan.notCarried).toEqual(["approval"]);
    const planned = plan.calls[0]!;
    const { hash, receipt } = await send(person, planned, "publish fund");
    const address = await confirmMade(client, planned, person.address, hash);
    const block = Number(receipt.blockNumber);
    note(`fund: ${address}`);
    api.funds.push({ address, block, stocks: STOCKS, rules });

    await act(OFFER_KIND.fund, address, other, {
      action: "invest",
      amount: 20,
    });
    await api.keep();
    const vault = await client.readContract({
      address,
      abi: strategyFundAbi,
      functionName: "vault",
    });
    expect((await held(vault)).a).toBeGreaterThan(0n);
    expect((await held(vault)).b).toBeGreaterThan(0n);

    await act(OFFER_KIND.fund, address, other, { action: "leave", share: 1 });
    expect(await balanceOf(tokens[A_STOCK]!, other.address)).toBeGreaterThan(
      0n
    );
    api.funds.length = 0;
  });

  async function deployBasket(
    name: string,
    visibility: Basket["visibility"],
    weighting: Basket["weighting"],
    weights?: number[]
  ) {
    const basket = {
      id: name,
      name,
      symbol: name.slice(0, 8).toUpperCase(),
      visibility,
      weighting,
      stocks: STOCKS.map((symbol, i) => ({ symbol, weight: weights?.[i] })),
    } as Basket;
    const plan = await planBasketDeploy(
      chain,
      INVEST_MARKET,
      basket,
      person.address
    );
    const step = plan.calls[0] as { to: Address; data: Hex };
    const { hash } = await send(person, step, `deploy basket ${name}`);
    const address = await confirmBasketDeploy(
      client,
      chain,
      INVEST_MARKET,
      basket,
      person.address,
      hash
    );
    note(`basket ${name}: ${address}`);
    return address;
  }

  const shares = (basket: Address, who: Address) => balanceOf(basket, who);

  // A deposit waits for a round, which the keeper runs; then the shares are collected
  async function putIn(
    basket: Address,
    who: PrivateKeyAccount,
    amount: number
  ) {
    await act(OFFER_KIND.basket, basket, who, { action: "invest", amount });
    await api.keep();
    await act(OFFER_KIND.basket, basket, who, { action: "claim" });
  }

  async function valueIn(basket: Address, symbol: string) {
    const units = await balanceOf(tokens[symbol]!, basket);
    return (Number(units) / 1e8) * (await priceOf(tokens[symbol]!));
  }

  it("a private basket: its maker invests and leaves, nobody else can", async () => {
    only();
    const basket = await deployBasket("E2EPRIV", "private", "equal");
    await expect(
      act(OFFER_KIND.basket, basket, other, { action: "invest", amount: 5 })
    ).rejects.toThrow("private basket");
    await putIn(basket, person, 20);
    expect(await shares(basket, person.address)).toBeGreaterThan(0n);
    expect(await valueIn(basket, A_STOCK)).toBeGreaterThan(8);
    await act(OFFER_KIND.basket, basket, person, { action: "leave", share: 1 });
    expect(await shares(basket, person.address)).toBe(0n);
  });

  let equalBasket: Address;

  it("public baskets weighted equally, by liquidity and by own numbers", async () => {
    only();
    equalBasket = await deployBasket("E2EEQUAL", "public", "equal");
    const liquid = await deployBasket("E2ELIQ", "public", "liquidity");
    const custom = await deployBasket("E2ECUST", "public", "custom", [70, 30]);
    for (const basket of [equalBasket, liquid, custom])
      await act(OFFER_KIND.basket, basket, other, {
        action: "invest",
        amount: 20,
      });
    await api.keep();
    for (const basket of [equalBasket, liquid, custom]) {
      await act(OFFER_KIND.basket, basket, other, { action: "claim" });
      expect(await shares(basket, other.address)).toBeGreaterThan(0n);
      const a = await valueIn(basket, A_STOCK);
      const b = await valueIn(basket, B_STOCK);
      note(
        `weights ${basket}: ${a.toFixed(2)} ${A_STOCK}, ${b.toFixed(2)} ${B_STOCK}`
      );
    }
    expect(await valueIn(custom, A_STOCK)).toBeGreaterThan(13);
    expect(await valueIn(custom, B_STOCK)).toBeLessThan(7);
    // The deeper pool is given more
    expect(await valueIn(liquid, B_STOCK)).toBeGreaterThan(
      await valueIn(liquid, A_STOCK)
    );
    await act(OFFER_KIND.basket, custom, other, { action: "leave", share: 1 });
    expect(await shares(custom, other.address)).toBe(0n);
  });

  it("a basket inside a private vault, through a pool for the basket's token", async () => {
    only();
    await putIn(equalBasket, person, 600);
    const price = 1;
    await call(
      keeper,
      TEST_MARKET.poolFactory,
      "createPool",
      [equalBasket, TEST_MARKET.usdc, TEST_MARKET.tickSpacing, 5],
      "pool for the basket"
    );
    const pool = await poolOf(equalBasket);
    note(`basket pool: ${pool}`);
    await call(person, equalBasket, "transfer", [pool, USDC(500)], "seed shares");
    await call(
      keeper,
      TEST_MARKET.usdc,
      "mint",
      [pool, USDC(500 * price)],
      "seed usdc"
    );
    await call(keeper, pool, "sync", [], "open the pool");

    const rules = rulesFrom([{ type: "stop-loss", limit: 0.2 }]);
    const setups = [
      {
        token: equalBasket,
        pool,
        router: INVEST_MARKET.router,
        tickSpacing: TEST_MARKET.tickSpacing,
      },
      ...(await setupsOf(client, chain, INVEST_MARKET, [A_STOCK])),
    ];
    const data = encodeDeployData({
      abi: strategyVaultAbi,
      bytecode: STRATEGY_VAULT_BYTECODE,
      args: [
        person.address,
        INVEST_MARKET.callbackProxy,
        TEST_MARKET.usdc,
        INVEST_MARKET.keeper,
        vaultRules(rules, 2),
        setups,
        vaultMoreRules(rules, ["BASKET", A_STOCK]),
      ],
    });
    const { receipt } = await send(person, { data }, "vault holding a basket");
    const address = receipt.contractAddress!;
    const block = Number(receipt.blockNumber);
    note(`vault holding a basket: ${address}`);
    api.vaults.push({ address, block, stocks: ["BASKET", A_STOCK], rules });
    await invest(address, 8);
    await api.keep();
    await api.keep();
    expect(await balanceOf(equalBasket, address)).toBeGreaterThan(0n);
    expect((await held(address)).a).toBeGreaterThan(0n);
    await empty(address);
    expect(await balanceOf(equalBasket, address)).toBe(0n);
  });

  it("reactive alone: buys a deposit and stops a loss with no keeper", async () => {
    only();
    const vault = await makeVault(
      rulesFrom([{ type: "stop-loss", limit: 0.05 }]),
      "reactive-alone"
    );
    await wireReactive({
      owner: person,
      vault,
      sender: keeper.address,
      pools: [await poolOf(tokens[A_STOCK]!)],
    });
    await invest(vault, 20);
    await until("the deposit is bought", async () => {
      const now = await held(vault);
      return now.a > 0n && now.b > 0n;
    });

    await movePrice(keeper, tokens[A_STOCK]!, 0.92);
    await until("the stop sells", async () => (await held(vault)).a === 0n);
    expect((await held(vault)).b).toBeGreaterThan(0n);
    await movePrice(keeper, tokens[A_STOCK]!, 1 / 0.92);
    await empty(vault);
  });

  it("a published fund takes its signals through its publisher's reactive contract", async () => {
    only();
    api.setSeries(A_STOCK, [200, 200]);
    api.setSeries(B_STOCK, [100, 100]);
    const rules = rulesFrom([
      {
        type: "sell-when",
        condition: {
          left: { symbol: A_STOCK, indicator: { kind: "price" } },
          op: "<",
          right: { value: 100 },
        },
      },
    ]);
    const plan = await planFund(client, chain, INVEST_MARKET, record(rules), {
      symbol: "E2ES",
      wallet: person.address,
    });
    const planned = plan.calls[0]!;
    const sent = await send(person, planned, "publish signal fund");
    const address = await confirmMade(
      client,
      planned,
      person.address,
      sent.hash
    );
    const block = Number(sent.receipt.blockNumber);
    note(`signal fund: ${address}`);
    await waitForCode(address);
    api.funds.push({ address, block, stocks: STOCKS, rules });
    const vault = await client.readContract({
      address,
      abi: strategyFundAbi,
      functionName: "vault",
    });
    await wireReactive({
      owner: person,
      vault,
      namedOn: address,
      sender: keeper.address,
    });

    await act(OFFER_KIND.fund, address, other, {
      action: "invest",
      amount: 20,
    });
    await until("the investment is bought", async () => {
      const now = await held(vault);
      return now.a > 0n && now.b > 0n;
    });

    api.setSeries(A_STOCK, [200, 50]);
    await api.keep();
    await until("the fund sells", async () => {
      const now = await held(vault);
      return now.a === 0n && now.b === 0n;
    });
    await act(OFFER_KIND.fund, address, other, { action: "leave", share: 1 });
    api.funds.length = 0;
  });

  // Left standing for the Reactive step, which is done by hand: see the report
  it("leaves a funded vault for the reactive contract", async () => {
    only();
    const vault = await makeVault(
      rulesFrom([{ type: "stop-loss", limit: 0.01 }]),
      "reactive"
    );
    await allow(person, TEST_MARKET.usdc, vault);
    expect(vault).toMatch(/^0x/);
    note(
      `reactive vault: ${vault} pool ${await poolOf(tokens[A_STOCK]!)} data ${encodeFunctionData({ abi: strategyVaultAbi, functionName: "deposit", args: [USDC(10)] })}`
    );
  });
});
