import { Bytes, dataSource } from "@graphprotocol/graph-ts";

import {
  Bought,
  BuyingApproved,
  Deposited,
  PortfolioStopHit,
  Sold,
  StopLossHit,
  TakeProfitHit,
  Withdrawn,
  ExecutorChanged,
  ReactiveChanged,
  TradeApproved,
  ExitStarted,
  SignalPosted,
} from "../generated/templates/StrategyVault/StrategyVault";
import { actionOf } from "./actions";

// The vault or the fund it is listed as, which for a fund is not the contract that sent the event
function listing(): Bytes {
  return dataSource.context().getBytes("listing");
}

export function handleDeposited(event: Deposited): void {
  const action = actionOf(event, listing(), "deposit");
  action.amount = event.params.amount;
  action.save();
}

export function handleWithdrawn(event: Withdrawn): void {
  const action = actionOf(event, listing(), "withdraw");
  action.token = event.params.token;
  action.amount = event.params.amount;
  action.save();
}

export function handleBought(event: Bought): void {
  const action = actionOf(event, listing(), "buy");
  action.token = event.params.stock;
  action.amount = event.params.usdcSpent;
  action.received = event.params.stockReceived;
  action.save();
}

export function handleSold(event: Sold): void {
  const action = actionOf(event, listing(), "sell");
  action.token = event.params.stock;
  action.amount = event.params.stockSold;
  action.received = event.params.usdcReceived;
  action.save();
}

export function handleStopLoss(event: StopLossHit): void {
  const action = actionOf(event, listing(), "stopLoss");
  action.token = event.params.stock;
  action.amount = event.params.value;
  action.save();
}

export function handleTakeProfit(event: TakeProfitHit): void {
  const action = actionOf(event, listing(), "takeProfit");
  action.token = event.params.stock;
  action.amount = event.params.value;
  action.save();
}

export function handlePortfolioStop(event: PortfolioStopHit): void {
  const action = actionOf(event, listing(), "portfolioStop");
  action.amount = event.params.value;
  action.save();
}

export function handleBuyingApproved(event: BuyingApproved): void {
  const action = actionOf(event, listing(), "approveBuying");
  action.amount = event.params.amount;
  action.save();
}

export function handleExecutorChanged(event: ExecutorChanged): void {
  const action = actionOf(event, listing(), "executorChanged");
  action.person = event.params.executor;
  action.save();
}

export function handleReactiveChanged(event: ReactiveChanged): void {
  const action = actionOf(event, listing(), "reactiveChanged");
  action.person = event.params.reactive;
  action.save();
}

export function handleTradeApproved(event: TradeApproved): void {
  const action = actionOf(event, listing(), "tradeApproved");
  action.detail = event.params.id.toHexString();
  action.save();
}

export function handleExitStarted(event: ExitStarted): void {
  const action = actionOf(event, listing(), "exitStarted");
  action.token = event.params.stock;
  action.amount = event.params.amount;
  action.detail = event.params.reason.toString();
  action.save();
}

export function handleSignalPosted(event: SignalPosted): void {
  const action = actionOf(event, listing(), "signal");
  action.token = event.params.stock;
  action.detail = event.params.code.toString() + ":" + event.params.value.toString();
  action.save();
}
