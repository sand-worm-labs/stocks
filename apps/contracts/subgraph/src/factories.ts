import { Address, BigInt, Bytes, DataSourceContext, ethereum } from "@graphprotocol/graph-ts";

import { BasketCreated } from "../generated/BasketFactory/BasketFactory";
import { BasketCreated as OldBasketCreated } from "../generated/BasketFactoryV1/BasketFactoryV1";
import { Basket as BasketContract } from "../generated/BasketFactory/Basket";
import { FundMade, VaultMade } from "../generated/VaultMaker/VaultMaker";
import { StrategyVault as VaultContract } from "../generated/VaultMaker/StrategyVault";
import { Basket, Vault } from "../generated/schema";
import { Basket as BasketTemplate, StrategyFund, StrategyVault } from "../generated/templates";
import { readStocks } from "./stocks";

// What both factories say of a basket they made
function addBasket(address: Address, curator: Address, keeper: Address, name: string, symbol: string, ref: Bytes, event: ethereum.Event): void {
  const basket = new Basket(address);
  const contract = BasketContract.bind(address);
  basket.curator = curator;
  basket.keeper = keeper;
  basket.name = name;
  basket.symbol = symbol;
  basket.ref = ref;
  basket.isPrivate = contract.isPrivate();
  basket.weighting = contract.weighting();
  readStocks(basket);
  basket.block = event.block.number;
  basket.createdAt = event.block.timestamp;
  basket.save();
  BasketTemplate.create(address);
}

export function handleBasketCreated(event: BasketCreated): void {
  const made = event.params;
  addBasket(made.basket, made.curator, made.keeper, made.name, made.symbol, made.ref, event);
}

// The first factory said no ref, so its baskets are tied to no draft
export function handleOldBasketCreated(event: OldBasketCreated): void {
  const made = event.params;
  addBasket(made.basket, made.curator, made.keeper, made.name, made.symbol, new Bytes(32), event);
}

function vaultStocks(address: Address): Bytes[] {
  const contract = VaultContract.bind(address);
  const count = contract.stockCount().toI32();
  const stocks: Bytes[] = [];
  for (let position = 0; position < count; position++) {
    stocks.push(contract.stockList(BigInt.fromI32(position)));
  }
  return stocks;
}

function list(id: Address, kind: string, owner: Address, vault: Address, details: string, event: ethereum.Event): void {
  const listed = new Vault(id);
  listed.kind = kind;
  listed.owner = owner;
  listed.vault = vault;
  listed.details = details;
  listed.stocks = vaultStocks(vault);
  listed.block = event.block.number;
  listed.createdAt = event.block.timestamp;
  listed.save();

  // What happens in a fund's vault is recorded against the fund
  const context = new DataSourceContext();
  context.setBytes("listing", id);
  StrategyVault.createWithContext(vault, context);
}

export function handleVaultMade(event: VaultMade): void {
  list(event.params.vault, "vault", event.params.owner, event.params.vault, event.params.details, event);
}

export function handleFundMade(event: FundMade): void {
  list(event.params.fund, "fund", event.params.manager, event.params.vault, event.params.details, event);
  StrategyFund.create(event.params.fund);
}
