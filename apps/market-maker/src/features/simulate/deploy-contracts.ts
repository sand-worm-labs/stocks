import { readFile } from "node:fs/promises"
import type { Abi, Address, Hex } from "viem"
import { accountOf, send } from "../../infrastructure/base-sepolia/send.js"
import type { Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js"

type DeployedContracts = { faucet: Address; usdc: Address; poolFactory: Address; router: Address }

// What the faucet gives for a claim, as `script/market/DeployStockFaucet.s.sol` sets it: 1,000 of a stock, in its 8 decimals
const AMOUNT_PER_CLAIM = 1_000n * 10n ** 8n

const stockFactoryAbi = [{ type: "function", name: "setRouter", stateMutability: "nonpayable", inputs: [{ name: "router_", type: "address" }], outputs: [] }] as const

type Artifact = { abi: Abi; bytecode: { object: Hex } }

// The four contracts the market needs, from the compiled files `forge build` leaves in `out`, deployed as the scripts in `apps/contracts/script/market` do
export async function deployContracts(chain: Testnet, out: string): Promise<DeployedContracts> {
  const usdc = await deploy(chain, out, "TestUSDC", [])
  const faucet = await deploy(chain, out, "StockFaucet", [AMOUNT_PER_CLAIM])
  const poolFactory = await deploy(chain, out, "StockPoolFactory", [])
  const router = await deploy(chain, out, "StockRouter", [poolFactory])
  await send(chain, { address: poolFactory, abi: stockFactoryAbi, functionName: "setRouter", args: [router] })
  return { faucet, usdc, poolFactory, router }
}

async function deploy(chain: Testnet, out: string, name: string, args: unknown[]): Promise<Address> {
  const artifact = await readArtifact(out, name)
  const hash = await chain.wallet.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode.object,
    args,
    account: chain.wallet.account ?? accountOf(chain),
    chain: chain.wallet.chain,
  })
  const { contractAddress } = await chain.testnet.waitForTransactionReceipt({ hash })
  if (!contractAddress) throw new Error(`${name} was not deployed`)
  return contractAddress
}

async function readArtifact(out: string, name: string): Promise<Artifact> {
  try {
    return JSON.parse(await readFile(`${out}/${name}.sol/${name}.json`, "utf8")) as Artifact
  } catch {
    throw new Error(`${name} is not compiled in ${out}: run forge build in apps/contracts`)
  }
}
