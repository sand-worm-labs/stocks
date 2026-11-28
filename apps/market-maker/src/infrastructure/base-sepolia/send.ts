import type { Abi, Address, Hex, WalletClient } from "viem"
import type { Testnet } from "./testnet-clients.js"
import { inBatches } from "../../common/batches.js"
import { errorMessage, log } from "../../common/log.js"

export type Call = { address: Address; abi: Abi; functionName: string; args?: readonly unknown[] }

// Sends one transaction and waits for the receipt, so a call that reverted is an error here and not a gap found later.
export async function send(chain: Testnet, call: Call): Promise<Hex> {
  const hash = await submit(chain, call)
  await confirm(chain, call, hash)
  return hash
}

// The account the wallet sends from
export function accountOf(chain: Testnet): Address {
  const account = chain.wallet.account
  if (!account) throw new Error("the wallet client has no account")
  return account.address
}

type Failure = { call: Call; error: unknown }

type Sent = { count: number; failures: Failure[] }

// Sends the calls one after another, each with the next nonce and none waiting for the one before, so they land in the same few blocks, and waits for the last
// to be mined, which is after all the others. A call that cannot be sent (it would revert) is left out and does not take a nonce, so it cannot leave a gap that
// holds back the ones after it. The calls must not depend on each other, because they are all sent before the first is in a block; and a call that is sent
// and then reverts is not seen here, so a caller reads the chain afterwards to see what happened.
export async function sendMany(chain: Testnet, calls: Call[]): Promise<Sent> {
  if (calls.length === 0) return { count: 0, failures: [] }

  let nonce = await chain.testnet.getTransactionCount({ address: accountOf(chain), blockTag: "pending" })
  const failures: Failure[] = []
  let last: Hex | undefined
  let count = 0
  for (const call of calls) {
    try {
      last = await submit(chain, call, nonce)
      nonce++
      count++
    } catch (error) {
      failures.push({ call, error })
    }
  }
  if (last) await chain.testnet.waitForTransactionReceipt({ hash: last })
  return { count, failures }
}

async function submit(chain: Testnet, call: Call, nonce?: number): Promise<Hex> {
  // viem types each call by its ABI; the calls here are checked by the tests and by the chain, so the ABI is loose at this one seam
  const request = { ...call, account: chain.wallet.account, chain: chain.wallet.chain, nonce } as Parameters<WalletClient["writeContract"]>[0]
  return chain.wallet.writeContract(request)
}

async function confirm(chain: Testnet, call: Call, hash: Hex): Promise<void> {
  const receipt = await chain.testnet.waitForTransactionReceipt({ hash })
  if (receipt.status !== "success") throw new Error(`${call.functionName} reverted in ${hash}`)
}

// Sends the calls in batches of `batchSize`, each batch in the same few blocks, and says how far it got. A call that cannot be sent is said, up to three a
// batch, and left out. Answers how many were sent.
export async function sendInBatches(chain: Testnet, batchSize: number, calls: Call[], what: string): Promise<number> {
  let done = 0
  for (const batch of inBatches(calls, batchSize)) {
    const { count, failures } = await sendMany(chain, batch)
    done += count
    for (const { call, error } of failures.slice(0, 3)) log(`${call.functionName} could not be sent: ${errorMessage(error)}`)
    log(`${what}: ${done} of ${calls.length} sent`)
  }
  return done
}
