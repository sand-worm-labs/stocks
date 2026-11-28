import type { Creation } from "../../infrastructure/base-mainnet/exchanges.js"

// A pool the events and an exchange's list both gave is one pool; the event is kept, because it says the block the pool was made in
export function mergeCreations(fromEvents: Creation[], listed: Creation[]): Creation[] {
  const seen = new Set(fromEvents.map(({ id }) => id.toLowerCase()))
  const onlyListed = listed.filter(({ id }) => !seen.has(id.toLowerCase()))
  return [...fromEvents, ...onlyListed]
}
