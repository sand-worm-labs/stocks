import { Injectable } from "@nestjs/common";
import { type Address, type Hex } from "viem";
import { DataSource, IsNull, Not } from "typeorm";

import { BasketsService } from "@/features/baskets/baskets.service";
import { Basket } from "@/features/baskets/entities/basket.entity";
import { asUsdc } from "@/features/money/shares";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import { createInvestClient } from "@/infrastructure/chain/invest-chain";

import { refuse, sameAddress } from "./call";
import { confirmBasketDeploy, planBasketDeploy } from "./deploy-basket";
import { PublishedFund } from "./entities/published-fund.entity";
import { INVEST_MARKET, OFFER_KIND, type OfferKind } from "./invest.constants";
import type {
  InvestRequest,
  PlanFundRequest,
  PublishFundRequest,
} from "./invest.schema";
import { planInvestment } from "./plan-investment";
import { confirmFund, planFund } from "./publish-fund";
import {
  positionOf,
  readBasket,
  readDeposits,
  readFund,
} from "./read-position";

// Something that can be invested in: a deployed basket or a published fund
export type Offer = {
  kind: OfferKind;
  address: string;
  name: string;
  symbol: string;
  stocks: { symbol: string; share?: number }[];
  isMine: boolean;
  // The strategy a fund of the person's own was published from
  strategyId?: string;
};

function sharesInBasket({ weighting, stocks }: Basket) {
  const total = stocks.reduce((sum, { weight }) => sum + (weight ?? 0), 0);
  return stocks.map(({ symbol, weight }) => {
    if (weighting === "equal") return { symbol, share: 1 / stocks.length };
    if (weighting === "custom") return { symbol, share: (weight ?? 0) / total };
    // Worked out by the contract in each round, from the pools' depth
    return { symbol };
  });
}

const basketOffer = (basket: Basket, ownerId: string): Offer => ({
  kind: basket.visibility === "public" ? OFFER_KIND.etf : OFFER_KIND.basket,
  address: basket.address!,
  name: basket.name,
  symbol: basket.symbol,
  stocks: sharesInBasket(basket),
  isMine: basket.ownerId === ownerId,
});

const fundOffer = (fund: PublishedFund, ownerId: string): Offer => ({
  kind: OFFER_KIND.fund,
  address: fund.address,
  name: fund.name,
  symbol: fund.symbol,
  stocks: fund.stocks.map(symbol => ({
    symbol,
    share: 1 / fund.stocks.length,
  })),
  isMine: fund.ownerId === ownerId,
  strategyId: fund.ownerId === ownerId ? fund.strategyId : undefined,
});

@Injectable()
export class InvestService {
  private readonly client = createInvestClient();

  constructor(
    private readonly dataSource: DataSource,
    private readonly baskets: BasketsService,
    private readonly engine: StrategyEngine
  ) {}

  // Everyone's public baskets and funds, and the person's own private ones
  async offers(ownerId: string): Promise<Offer[]> {
    const deployed = { address: Not(IsNull()) };
    const [baskets, funds] = await Promise.all([
      this.basketRows.find({
        where: [
          { ...deployed, visibility: "public" },
          { ...deployed, ownerId },
        ],
        order: { updatedAt: "DESC" },
      }),
      this.fundRows.find({ order: { publishedAt: "DESC" } }),
    ]);
    return [
      ...baskets.map(basket => basketOffer(basket, ownerId)),
      ...funds.map(fund => fundOffer(fund, ownerId)),
    ];
  }

  async one(ownerId: string, address: string, wallet?: string) {
    const offer = await this.offer(ownerId, address);
    const at = offer.address as Address;
    const holder = wallet as Address | undefined;

    if (offer.kind === OFFER_KIND.fund) {
      const fund = await readFund(this.client, at, holder);
      const position = holder ? positionOf(fund) : undefined;
      return { ...offer, worth: fund.worth, position };
    }

    const symbols = offer.stocks.map(({ symbol }) => symbol);
    const basket = await readBasket(
      this.client,
      this.engine.chain,
      at,
      symbols,
      holder
    );
    const deposits = holder ? await readDeposits(this.client, at, holder) : [];
    const sum = (isPriced: boolean) =>
      deposits
        .filter(deposit => deposit.isPriced === isPriced)
        .reduce((total, { amount }) => total + asUsdc(amount), 0);
    const position = holder
      ? { ...positionOf(basket), waiting: sum(false), toCollect: sum(true) }
      : undefined;
    return {
      ...offer,
      worth: basket.worth,
      deposited: asUsdc(basket.totalDeposited),
      position,
    };
  }

  async plan(ownerId: string, address: string, request: InvestRequest) {
    const offer = await this.offer(ownerId, address);
    const target = {
      kind: offer.kind,
      address: offer.address as Address,
      stockCount: offer.stocks.length,
    };
    return planInvestment(this.client, this.engine.chain, target, request);
  }

  async planDeploy(ownerId: string, id: string, wallet: string) {
    const basket = await this.baskets.owned(ownerId, id);
    return planBasketDeploy(
      this.engine.chain,
      INVEST_MARKET,
      basket,
      wallet as Address
    );
  }

  async confirmDeploy(
    ownerId: string,
    id: string,
    wallet: string,
    hash: string
  ) {
    const basket = await this.baskets.owned(ownerId, id);
    const address = await confirmBasketDeploy(
      this.client,
      this.engine.chain,
      INVEST_MARKET,
      basket,
      wallet as Address,
      hash as Hex
    );
    const taken = await this.basketRows.existsBy({ address });
    if (taken) refuse("That contract is already listed", 409);
    await this.basketRows.update({ id, ownerId }, { address });
    return { address };
  }

  async planPublish(ownerId: string, request: PlanFundRequest) {
    const record = await this.engine.steps.owned(ownerId, request.strategyId);
    const published = await this.fundRows.existsBy({
      ownerId,
      strategyId: record.id,
    });
    if (published) refuse("This strategy is already a fund", 409);
    return planFund(
      this.client,
      this.engine.chain,
      INVEST_MARKET,
      record,
      request
    );
  }

  async publish(ownerId: string, request: PublishFundRequest) {
    const { strategyId, symbol, wallet, hash } = request;
    const planned = await this.planPublish(ownerId, request);
    const record = await this.engine.steps.owned(ownerId, strategyId);
    const { address, block } = await confirmFund(
      this.client,
      planned.calls[0]!.data,
      wallet as Address,
      hash as Hex
    );
    await this.fundRows.insert({
      address,
      ownerId,
      strategyId,
      name: record.name,
      symbol,
      stocks: planned.stocks,
      manager: wallet,
      block,
    });
    return { address };
  }

  // What the worker has to trade for
  async fundAddresses() {
    const funds = await this.fundRows.find();
    return funds.map(({ address, block }) => ({ address, block }));
  }

  private async offer(ownerId: string, address: string) {
    const offers = await this.offers(ownerId);
    const found = offers.find(offer => sameAddress(offer.address, address));
    return found ?? refuse("That wasn't found", 404);
  }

  private get basketRows() {
    return this.dataSource.getRepository(Basket);
  }

  private get fundRows() {
    return this.dataSource.getRepository(PublishedFund);
  }
}
