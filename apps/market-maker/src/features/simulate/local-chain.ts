import { spawn } from "node:child_process"
import { createTestClient, http, type Address, type Hex } from "viem"
import { baseSepolia } from "viem/chains"
import { sleep } from "../../common/sleep.js"

type LocalChain = {
  url: string
  // Gives an address ETH to send transactions with, and copies a contract onto an address, as a fork would have it
  fund: (address: Address) => Promise<void>
  copyContract: (address: Address, bytecode: Hex) => Promise<void>
  stop: () => void
}

const FUNDED = 1_000_000n * 10n ** 18n
const START_WAIT_MS = 15_000

// A chain of its own on this machine (Foundry's anvil), with Base Sepolia's chain id and the gas price asked for, which a simulation sends its transactions to
// and then throws away. Nothing on it costs anything, and nothing on it touches a real chain.
export async function startLocalChain(gasPrice: bigint): Promise<LocalChain> {
  const port = 20_000 + Math.floor(Math.random() * 20_000)
  const url = `http://127.0.0.1:${port}`
  const anvil = spawn(
    "anvil",
    ["--port", String(port), "--chain-id", String(baseSepolia.id), "--gas-price", String(gasPrice), "--base-fee", String(gasPrice), "--silent"],
    { stdio: "ignore" }
  )
  const stop = () => anvil.kill()

  const failedToStart = new Promise<never>((_, reject) => anvil.once("error", () => reject(new Error("anvil is not installed: it comes with Foundry (getfoundry.sh)"))))
  try {
    await Promise.race([waitUntilAnswering(url), failedToStart])
  } catch (error) {
    stop()
    throw error
  }

  const client = createTestClient({ chain: baseSepolia, mode: "anvil", transport: http(url) })
  return {
    url,
    fund: (address) => client.setBalance({ address, value: FUNDED }),
    copyContract: (address, bytecode) => client.setCode({ address, bytecode }),
    stop,
  }
}

async function waitUntilAnswering(url: string): Promise<void> {
  const deadline = Date.now() + START_WAIT_MS
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }) })
      if (response.ok) return
    } catch {
      // Not up yet
    }
    await sleep(200)
  }
  throw new Error("the local chain did not start")
}
