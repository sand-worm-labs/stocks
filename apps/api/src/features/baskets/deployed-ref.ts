import { keccak256, toBytes } from "viem";

import type { IndexedBasket } from "@/infrastructure/indexer/indexer.types";

// What a draft's basket announces when it is deployed
export const draftRef = (draftId: string) => keccak256(toBytes(draftId));

// Where each of these drafts is deployed. Only one made from a wallet of the person's counts: anyone can announce any ref.
export function deployedAddresses(
  draftIds: string[],
  baskets: IndexedBasket[],
  wallets: string[]
): Map<string, string> {
  const mine = new Map(
    baskets
      .filter(({ curator }) => wallets.includes(curator))
      .map(basket => [basket.ref.toLowerCase(), basket.address])
  );
  const found = draftIds.flatMap(id => {
    const address = mine.get(draftRef(id));
    return address ? ([[id, address]] as const) : [];
  });
  return new Map(found);
}
