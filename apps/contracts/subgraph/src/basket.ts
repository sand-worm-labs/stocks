import { Address, dataSource } from "@graphprotocol/graph-ts";

import {
  Bought,
  Claimed,
  CuratorChanged,
  CustomWeightSet,
  DepositCancelled,
  DepositRequested,
  KeeperChanged,
  Redeemed,
  Sold,
  StockDropped,
  StockRemoved,
  StocksAdded,
  MemberSet,
  RoundStarted,
  Valued,
  RoundDone,
  RoundAborted,
  CutoffRejected,
  PriceSkipped,
  TradeFailed,
  RedemptionOpened,
  RedemptionPaid,
  PayoutSkipped,
  Transfer,
} from "../generated/templates/Basket/Basket";
import { Basket } from "../generated/schema";
import { actionOf } from "./actions";
import { readStocks } from "./stocks";

function readStocksAgain(address: Address): void {
  const basket = Basket.load(address);
  if (!basket) return;
  readStocks(basket);
  basket.save();
}

export function handleStocksAdded(event: StocksAdded): void {
  const action = actionOf(event, event.address, "stocksAdded");
  action.amount = event.params.count;
  action.save();
  readStocksAgain(event.address);
}

export function handleStockDropped(event: StockDropped): void {
  const action = actionOf(event, event.address, "stockDropped");
  action.token = event.params.token;
  action.save();
  readStocksAgain(event.address);
}

export function handleStockRemoved(event: StockRemoved): void {
  const action = actionOf(event, event.address, "stockRemoved");
  action.token = event.params.token;
  action.save();
  readStocksAgain(event.address);
}

export function handleCustomWeightSet(event: CustomWeightSet): void {
  const action = actionOf(event, event.address, "weightSet");
  action.token = event.params.token;
  action.amount = event.params.weight;
  action.save();
  readStocksAgain(event.address);
}

export function handleCuratorChanged(event: CuratorChanged): void {
  const action = actionOf(event, event.address, "curatorChanged");
  action.person = event.params.curator;
  action.save();
  const basket = Basket.load(dataSource.address());
  if (!basket) return;
  basket.curator = event.params.curator;
  basket.save();
}

export function handleKeeperChanged(event: KeeperChanged): void {
  const action = actionOf(event, event.address, "keeperChanged");
  action.person = event.params.keeper;
  action.save();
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

export function handleMemberSet(event: MemberSet): void {
  const action = actionOf(event, event.address, "memberSet");
  action.person = event.params.member;
  action.detail = event.params.isMember ? "in" : "out";
  action.save();
}

export function handleRoundStarted(event: RoundStarted): void {
  const action = actionOf(event, event.address, "roundStarted");
  action.detail = event.params.epoch.toString();
  action.save();
}

export function handleValued(event: Valued): void {
  const action = actionOf(event, event.address, "valued");
  action.amount = event.params.value;
  action.received = event.params.deposits;
  action.detail = event.params.rate.toString();
  action.save();
}

export function handleRoundDone(event: RoundDone): void {
  const action = actionOf(event, event.address, "roundDone");
  action.save();
}

export function handleRoundAborted(event: RoundAborted): void {
  const action = actionOf(event, event.address, "roundAborted");
  action.save();
}

export function handleCutoffRejected(event: CutoffRejected): void {
  const action = actionOf(event, event.address, "cutoffRejected");
  action.amount = event.params.cutoff;
  action.save();
}

export function handlePriceSkipped(event: PriceSkipped): void {
  const action = actionOf(event, event.address, "priceSkipped");
  action.token = event.params.token;
  action.save();
}

export function handleTradeFailed(event: TradeFailed): void {
  const action = actionOf(event, event.address, "tradeFailed");
  action.token = event.params.token;
  action.save();
}

export function handleRedemptionOpened(event: RedemptionOpened): void {
  const action = actionOf(event, event.address, "redemptionOpened");
  action.person = event.params.person;
  action.amount = event.params.shares;
  action.save();
}

export function handleRedemptionPaid(event: RedemptionPaid): void {
  const action = actionOf(event, event.address, "redemptionPaid");
  action.person = event.params.person;
  action.detail = event.params.paidTo.toString();
  action.save();
}

export function handlePayoutSkipped(event: PayoutSkipped): void {
  const action = actionOf(event, event.address, "payoutSkipped");
  action.token = event.params.token;
  action.save();
}

export function handleTransfer(event: Transfer): void {
  const action = actionOf(event, event.address, "shareTransfer");
  action.person = event.params.from;
  action.to = event.params.to;
  action.amount = event.params.amount;
  action.save();
}
