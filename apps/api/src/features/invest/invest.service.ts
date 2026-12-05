import { Injectable } from "@nestjs/common";
import { type Address, type Hex } from "viem";

import { AccountsService } from "@/features/accounts/accounts.service";
import { BasketsService } from "@/features/baskets/baskets.service";
import { StocksService } from "@/features/market/stocks.service";
import { asUsdc } from "@/features/money/shares";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import { TRADE_CHAIN } from "@/features/strategies/trading/trade.constants";
import { createInvestClient } from "@/infrastructure/chain/invest-chain";
import { IndexerService } from "@/infrastructure/indexer/indexer.service";
import type { IndexedBasket } from "@/infrastructure/indexer/indexer.types";

import { refuse, sameAddress } from "./call";
import { confirmBasketDeploy, planBasketDeploy } from "./deploy-basket";
import { INVEST_MARKET, OFFER_KIND, type OfferKind } from "./invest.constants";
import { keptVaults } from "./kept-vaults";
import type {
  CreateVaultRequest,
  InvestRequest,
  PlanFundRequest,
  PlanVaultRequest,
  PublishFundRequest,
} from "./invest.schema";
import { basketStocks, type ListedVault, listedVaults } from "./listed";
import { confirmMade } from "./make-through-maker";
import { planInvestment } from "./plan-investment";
import { planVault, readVault } from "./private-vault";
import { planFund } from "./publish-fund";
import {
  positionOf,
  readBasket,
  readDeposits,
  readFund,
} from "./read-position";
import { symbolsByToken } from "./token-symbols";

// Something money can go into: a deployed basket, a published fund or the person's own vault
export type Offer = {
  kind: OfferKind;
  address: string;
  name: string;
  // A vault has no token, so no symbol
  symbol?: string;
  stocks: { symbol: string; share?: number }[];
  isMine: boolean;
  // The strategy a fund or vault of the person's own was made from
  strategyId?: string;
  // A vault only: the one wallet that can put money in or take it out
  wallet?: string;
};

const basketOffer = (
  basket: IndexedBasket,
  wallets: string[],
  symbols: Map<string, string>
): Offer => ({
  kind: basket.isPrivate ? OFFER_KIND.basket : OFFER_KIND.etf,
  address: basket.address,
  name: basket.name,
  symbol: basket.symbol,
  stocks: basketStocks(basket, symbols),
  isMine: wallets.includes(basket.curator),
});

const equalParts = (symbols: string[]) =>
  symbols.map(symbol => ({ symbol, share: 1 / symbols.length }));

function fundOffer(fund: ListedVault, wallets: string[]): Offer {
  const isMine = wallets.includes(fund.owner);
  return {
    kind: OFFER_KIND.fund,
    address: fund.address,
    name: fund.made.name,
    symbol: fund.made.symbol,
    stocks: equalParts(fund.made.stocks),
    isMine,
    strategyId: isMine ? fund.made.ref : undefined,
  };
}

const vaultOffer = (vault: ListedVault): Offer => ({
  kind: OFFER_KIND.vault,
  address: vault.address,
  name: vault.made.name,
  stocks: equalParts(vault.made.stocks),
  isMine: true,
  strategyId: vault.made.ref,
  wallet: vault.owner,
});

const newestFirst = <T extends { createdAt: number }>(listed: T[]) =>
  [...listed].sort((a, b) => b.createdAt - a.createdAt);

@Injectable()
export class InvestService {
  private readonly client = createInvestClient();

  constructor(
    private readonly accounts: AccountsService,
    private readonly baskets: BasketsService,
    private readonly engine: StrategyEngine,
    private readonly indexer: IndexerService,
    private readonly stocks: StocksService
  ) {}

  // Everyone's public baskets and funds, and the person's own private baskets and vaults
  async offers(ownerId: string): Promise<Offer[]> {
    const [{ baskets, vaults }, wallets] = await Promise.all([
      this.indexer.deployed(),
      this.wallets(ownerId),
    ]);
    const open = baskets.filter(
      basket => !basket.isPrivate || wallets.includes(basket.curator)
    );
    const market = open.length ? await this.stocks.source.getStocks() : [];
    const symbols = open.length
      ? await symbolsByToken(
          this.engine.chain,
          market.map(({ symbol }) => symbol)
        )
      : new Map<string, string>();
    const listed = newestFirst(listedVaults(vaults));
    const mine = listed.filter(
      ({ kind, owner }) => kind === "vault" && wallets.includes(owner)
    );
    const funds = listed.filter(({ kind }) => kind === "fund");
    return [
      ...mine.map(vaultOffer),
      ...newestFirst(open).map(basket => basketOffer(basket, wallets, symbols)),
      ...funds.map(fund => fundOffer(fund, wallets)),
    ];
  }

  async one(ownerId: string, address: string, wallet?: string) {
    const offer = await this.offer(ownerId, address);
    const at = offer.address as Address;
    const holder = wallet as Address | undefined;

    if (offer.kind === OFFER_KIND.vault) {
      const vault = await readVault(this.client, at);
      const isOwner = !!holder && sameAddress(holder, offer.wallet!);
      const position = isOwner
        ? {
            hasShares: vault.hasMoney,
            value: vault.worth,
            toAllow: vault.toAllow,
          }
        : undefined;
      return { ...offer, worth: vault.worth, position };
    }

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
    const basket = await this.draftToDeploy(ownerId, id);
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
    await this.remember(ownerId, wallet);
    return { address };
  }

  async planPublish(ownerId: string, request: PlanFundRequest) {
    const record = await this.engine.steps.getOwned(
      ownerId,
      request.strategyId
    );
    const published = await this.hasMade(ownerId, "fund", request);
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
    const planned = await this.planPublish(ownerId, request);
    const address = await confirmMade(
      this.client,
      planned.calls[0]!,
      request.wallet as Address,
      request.hash as Hex
    );
    await this.remember(ownerId, request.wallet);
    return { address };
  }

  async planNewVault(ownerId: string, request: PlanVaultRequest) {
    const record = await this.engine.steps.getOwned(
      ownerId,
      request.strategyId
    );
    const made = await this.hasMade(ownerId, "vault", request);
    if (made) refuse("This strategy already has a private vault", 409);
    return planVault(
      this.client,
      this.engine.chain,
      INVEST_MARKET,
      record,
      request.wallet as Address
    );
  }

  async createVault(ownerId: string, request: CreateVaultRequest) {
    const planned = await this.planNewVault(ownerId, request);
    const address = await confirmMade(
      this.client,
      planned.calls[0]!,
      request.wallet as Address,
      request.hash as Hex
    );
    await this.remember(ownerId, request.wallet);
    return { address };
  }

  // What the worker has to trade for
  async vaultAddresses() {
    return this.kept("vault");
  }

  async fundAddresses() {
    return this.kept("fund");
  }

  private async kept(wanted: ListedVault["kind"]) {
    const { vaults } = await this.indexer.deployed();
    const listed = listedVaults(vaults)
      .filter(({ kind }) => kind === wanted)
      .map(({ address, block, made }) => ({
        address,
        block,
        stocks: made.stocks,
        rules: made.rules,
      }));
    return keptVaults(listed, this.market);
  }

  // Whether the strategy already has one, made from any wallet of the person's, the one asking with included
  private async hasMade(
    ownerId: string,
    wanted: ListedVault["kind"],
    { strategyId, wallet }: PlanVaultRequest
  ) {
    const [{ vaults }, wallets] = await Promise.all([
      this.indexer.deployed(),
      this.wallets(ownerId),
    ]);
    const theirs = [...wallets, wallet.toLowerCase()];
    return listedVaults(vaults).some(
      ({ kind, owner, made }) =>
        kind === wanted && made.ref === strategyId && theirs.includes(owner)
    );
  }

  private async draftToDeploy(ownerId: string, id: string) {
    const basket = await this.baskets.owned(ownerId, id);
    const address = await this.baskets.addressOf(ownerId, id);
    if (address) refuse("It is already deployed", 409);
    return basket;
  }

  // What is deployed is listed by the wallets of the account, so the one that just deployed has to be among them
  private async remember(ownerId: string, wallet: string) {
    await this.accounts.ensure(ownerId, [wallet], TRADE_CHAIN.id);
    this.indexer.forget();
  }

  private wallets(ownerId: string) {
    return this.accounts.wallets(ownerId, TRADE_CHAIN.id);
  }

  private get market() {
    return {
      chain: this.engine.chain,
      stocks: () => this.stocks.source.getStocks(),
    };
  }

  private async offer(ownerId: string, address: string) {
    const offers = await this.offers(ownerId);
    const found = offers.find(offer => sameAddress(offer.address, address));
    return found ?? refuse("That wasn't found", 404);
  }
}
