import { Address, BigInt, Bytes } from "@graphprotocol/graph-ts";

import { Basket as BasketContract } from "../generated/BasketFactory/Basket";
import { Basket } from "../generated/schema";

// The contract's number for a basket weighted by its maker's own numbers
const CUSTOM = 4;

// The events don't name the stocks added, so the basket is asked. One that was dropped is on its way out.
export function readStocks(basket: Basket): void {
  const contract = BasketContract.bind(Address.fromBytes(basket.id));
  const count = contract.stockCount().toI32();
  const stocks: Bytes[] = [];
  const weights: BigInt[] = [];
  for (let position = 0; position < count; position++) {
    const token = contract.stockAt(BigInt.fromI32(position));
    if (contract.isDropped(token)) continue;
    stocks.push(token);
    if (basket.weighting == CUSTOM) weights.push(contract.customWeight(token));
  }
  basket.stocks = stocks;
  basket.weights = weights;
}
