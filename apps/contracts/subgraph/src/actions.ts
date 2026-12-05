import { Bytes, ethereum } from "@graphprotocol/graph-ts";

import { Action } from "../generated/schema";

// The caller fills in what its event says, then saves
export function actionOf(event: ethereum.Event, target: Bytes, kind: string): Action {
  const action = new Action(event.transaction.hash.concatI32(event.logIndex.toI32()));
  action.target = target;
  action.kind = kind;
  action.block = event.block.number;
  action.timestamp = event.block.timestamp;
  action.transaction = event.transaction.hash;
  return action;
}
