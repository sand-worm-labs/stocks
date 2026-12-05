import { Invested, Left, Transfer } from "../generated/templates/StrategyFund/StrategyFund";
import { actionOf } from "./actions";

export function handleInvested(event: Invested): void {
  const action = actionOf(event, event.address, "invest");
  action.person = event.params.person;
  action.amount = event.params.amount;
  action.received = event.params.shares;
  action.save();
}

export function handleLeft(event: Left): void {
  const action = actionOf(event, event.address, "leave");
  action.person = event.params.person;
  action.amount = event.params.shares;
  action.save();
}

export function handleTransfer(event: Transfer): void {
  const action = actionOf(event, event.address, "shareTransfer");
  action.person = event.params.from;
  action.to = event.params.to;
  action.amount = event.params.amount;
  action.save();
}
