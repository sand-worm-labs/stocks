import { decodeFunctionData } from "viem"
import { describe, expect, it } from "vitest"

import { faucetAbi } from "@/lib/faucet/abi"
import { claimCall } from "@/lib/faucet/claim-call"

const faucet = `0x${"f".repeat(40)}` as const
const first = `0x${"1".repeat(40)}` as const
const second = `0x${"2".repeat(40)}` as const

describe("claimCall", () => {
  it("claims one stock with claim", () => {
    const { to, data } = claimCall(faucet, [first])
    expect(to).toBe(faucet)
    expect(decodeFunctionData({ abi: faucetAbi, data })).toMatchObject({ functionName: "claim", args: [first] })
  })

  it("claims several in one go with claimMany", () => {
    const { data } = claimCall(faucet, [first, second])
    expect(decodeFunctionData({ abi: faucetAbi, data })).toMatchObject({
      functionName: "claimMany",
      args: [[first, second]],
    })
  })
})
