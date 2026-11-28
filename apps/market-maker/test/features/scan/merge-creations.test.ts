import type { Hex } from "viem"
import { describe, expect, it } from "vitest"
import type { Creation } from "../../../src/infrastructure/base-mainnet/exchanges.js"
import { mergeCreations } from "../../../src/features/scan/merge-creations.js"
import { addressOf } from "../../support/addresses.js"

function creation(id: Hex, block: bigint | undefined): Creation {
  return { kind: "aerodrome-cl", id, token0: addressOf(1), token1: addressOf(2), tickSpacing: 10, fee: undefined, hooks: undefined, block, createdBy: addressOf(3), contract: addressOf(4), asPool: (name) => ({ name, address: addressOf(4), kind: "aerodrome-cl" }) }
}

describe("mergeCreations", () => {
  it("counts a pool the events and the list both gave once, keeping the event's block", () => {
    const merged = mergeCreations([creation("0xAB", 5n)], [creation("0xab", undefined), creation("0xcd", undefined)])
    expect(merged.map(({ id, block }) => [id, block])).toEqual([["0xAB", 5n], ["0xcd", undefined]])
  })
})
