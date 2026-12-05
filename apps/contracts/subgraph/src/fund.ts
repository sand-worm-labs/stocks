import { Invested, Left } from "../generated/templates/StrategyFund/StrategyFund";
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
