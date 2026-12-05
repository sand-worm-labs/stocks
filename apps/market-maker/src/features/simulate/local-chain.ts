import { spawn } from "node:child_process";
import { createTestClient, http, type Address, type Hex } from "viem";
import { baseSepolia } from "viem/chains";
import { sleep } from "../../common/sleep.js";

export type LocalChain = {
  url: string;
  fund: (address: Address) => Promise<void>;
  copyContract: (address: Address, bytecode: Hex) => Promise<void>;
  stop: () => void;
};

const FUNDED = 1_000_000n * 10n ** 18n;
const START_WAIT_MS = 15_000;

function spawnAnvil(port: number, gasPrice: bigint) {
  const options = {
    "--port": port,
    "--chain-id": baseSepolia.id,
    "--gas-price": gasPrice,
    "--base-fee": gasPrice,
  };
  const args = Object.entries(options).flatMap(([name, value]) => [
    name,
    String(value),
  ]);
  return spawn("anvil", [...args, "--silent"], { stdio: "ignore" });
}

// Rejects when anvil can't be run at all
function waitForSpawnError(anvil: ReturnType<typeof spawnAnvil>) {
  const missing = new Error(
    "anvil is not installed: it comes with Foundry (getfoundry.sh)"
  );
  return new Promise<never>((_, reject) =>
    anvil.once("error", () => reject(missing))
  );
}

export async function startLocalChain(gasPrice: bigint): Promise<LocalChain> {
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const url = `http://127.0.0.1:${port}`;
  const anvil = spawnAnvil(port, gasPrice);
  const stop = () => anvil.kill();

  try {
    await Promise.race([waitUntilAnswering(url), waitForSpawnError(anvil)]);
  } catch (error) {
    stop();
    throw error;
  }

  const client = createTestClient({
    chain: baseSepolia,
    mode: "anvil",
    transport: http(url),
  });
  return {
    url,
    fund: address => client.setBalance({ address, value: FUNDED }),
    copyContract: (address, bytecode) => client.setCode({ address, bytecode }),
    stop,
  };
}

async function waitUntilAnswering(url: string): Promise<void> {
  const deadline = Date.now() + START_WAIT_MS;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_chainId",
          params: [],
        }),
      });
      if (response.ok) return;
    } catch {
      // Not up yet
    }
    await sleep(200);
  }
  throw new Error("the local chain did not start");
}
