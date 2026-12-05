import { send, type Call } from "../../infrastructure/base-sepolia/send.js";
import type { Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js";

// Sends a call only when the chain says it would go through
export async function trySend(chain: Testnet, call: Call): Promise<boolean> {
  try {
    await chain.testnet.simulateContract({
      ...call,
      account: chain.wallet.account,
    });
  } catch {
    return false;
  }
  await send(chain, call);
  return true;
}
