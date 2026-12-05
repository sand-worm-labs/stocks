import { Address, dataSource } from "@graphprotocol/graph-ts";

import {
  Bought,
  Claimed,
  CuratorChanged,
  DepositCancelled,
  DepositRequested,
  KeeperChanged,
  Redeemed,
  Sold,
  StockDropped,
  StockRemoved,
  StocksAdded,
} from "../generated/templates/Basket/Basket";
import { Basket } from "../generated/schema";
import { actionOf } from "./actions";
import { basketStocks } from "./stocks";

function readStocksAgain(address: Address): void {
  const basket = Basket.load(address);
  if (!basket) return;
  basket.stocks = basketStocks(address);
  basket.save();
}

export function handleStocksAdded(event: StocksAdded): void {
  readStocksAgain(event.address);
}

export function handleStockDropped(event: StockDropped): void {
  readStocksAgain(event.address);
}

export function handleStockRemoved(event: StockRemoved): void {
  readStocksAgain(event.address);
}

export function handleCuratorChanged(event: CuratorChanged): void {
  const basket = Basket.load(dataSource.address());
  if (!basket) return;
  basket.curator = event.params.curator;
  basket.save();
}

export function handleKeeperChanged(event: KeeperChanged): void {
  const basket = Basket.load(dataSource.address());
  if (!basket) return;
  basket.keeper = event.params.keeper;
  basket.save();
}

export function handleDepositRequested(event: DepositRequested): void {
  const action = actionOf(event, event.address, "deposit");
  action.person = event.params.person;
  action.amount = event.params.amount;
  action.save();
}

export function handleDepositCancelled(event: DepositCancelled): void {
  const action = actionOf(event, event.address, "cancel");
  action.person = event.params.person;
  action.amount = event.params.amount;
  action.save();
}

export function handleClaimed(event: Claimed): void {
  const action = actionOf(event, event.address, "claim");
  action.person = event.params.person;
  action.received = event.params.shares;
  action.save();
}

export function handleRedeemed(event: Redeemed): void {
  const action = actionOf(event, event.address, "leave");
  action.person = event.params.person;
  action.amount = event.params.shares;
  action.save();
}

export function handleBought(event: Bought): void {
  const action = actionOf(event, event.address, "buy");
  action.token = event.params.token;
  action.amount = event.params.usdcSpent;
  action.received = event.params.stockReceived;
  action.save();
}

export function handleSold(event: Sold): void {
  const action = actionOf(event, event.address, "sell");
  action.token = event.params.token;
  action.amount = event.params.stockSold;
  action.received = event.params.usdcReceived;
  action.save();
}
