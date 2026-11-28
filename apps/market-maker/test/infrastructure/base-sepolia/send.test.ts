import type { Address, Hex } from "viem"
import { describe, expect, it } from "vitest"
import { sendMany, type Call } from "../../../src/infrastructure/base-sepolia/send.js"
import type { Testnet } from "../../../src/infrastructure/base-sepolia/testnet-clients.js"

// A made-up address for a test: the number, padded to 20 bytes
export function addressOf(n: number): Address {
  return `0x${n.toString(16).padStart(40, "0")}`
}

// A wallet that takes every call except those named "bad", and a chain that is at nonce 7 and says which receipts were waited for
function fakeChain() {
  const sentNonces: (number | undefined)[] = []
  const waitedFor: Hex[] = []
  const chain = {
    wallet: {
      account: { address: addressOf(1) },
      chain: undefined,
      writeContract: async (request: { functionName: string; nonce?: number }) => {
        if (request.functionName === "bad") throw new Error("would revert")
        sentNonces.push(request.nonce)
        return `0x${String(request.nonce).padStart(64, "0")}` as Hex
      },
    },
    testnet: {
      getTransactionCount: async () => 7,
      waitForTransactionReceipt: async ({ hash }: { hash: Hex }) => {
        waitedFor.push(hash)
        return { status: "success" }
      },
    },
  } as unknown as Testnet
  return { chain, sentNonces, waitedFor }
}

const call = (functionName: string): Call => ({ address: addressOf(2), abi: [], functionName })

describe("sendMany", () => {
  it("sends every call with the next nonce, and waits only for the last", async () => {
    const { chain, sentNonces, waitedFor } = fakeChain()

    const sent = await sendMany(chain, [call("a"), call("b"), call("c")])

    expect(sentNonces).toEqual([7, 8, 9])
    expect(sent).toEqual({ count: 3, failures: [] })
    expect(waitedFor).toEqual([`0x${"9".padStart(64, "0")}`])
  })

  it("leaves out a call that cannot be sent, and gives its nonce to the next", async () => {
    const { chain, sentNonces } = fakeChain()

    const sent = await sendMany(chain, [call("a"), call("bad"), call("c")])

    expect(sentNonces).toEqual([7, 8])
    expect(sent.count).toBe(2)
    expect(sent.failures.map(({ call: failed }) => failed.functionName)).toEqual(["bad"])
  })

  it("does nothing, and waits for nothing, when there is nothing to send", async () => {
    const { chain, waitedFor } = fakeChain()
    expect(await sendMany(chain, [])).toEqual({ count: 0, failures: [] })
    expect(waitedFor).toEqual([])
  })
})
