import { Address, BigInt, Bytes } from "@graphprotocol/graph-ts";

import { Basket } from "../generated/BasketFactory/Basket";

// The events don't name the stocks added, so the basket is asked. One that was dropped is on its way out.
export function basketStocks(address: Address): Bytes[] {
  const contract = Basket.bind(address);
  const count = contract.stockCount().toI32();
  const stocks: Bytes[] = [];
  for (let position = 0; position < count; position++) {
    const token = contract.stockAt(BigInt.fromI32(position));
    if (!contract.isDropped(token)) stocks.push(token);
  }
  return stocks;
}
