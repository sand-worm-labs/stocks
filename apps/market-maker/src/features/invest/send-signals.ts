import { zeroAddress, type Address } from "viem";

import { errorMessage, log } from "../../common/log.js";
import {
  vaultAbi,
  vaultReactiveAbi,
} from "../../infrastructure/base-sepolia/investing.abis.js";
import type { Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js";
import { trySend } from "./try-send.js";
import {
  answersFor,
  isSignalDue,
  type Answer,
  type Signal,
} from "./vault-work.js";

// Signals go to the owner's reactive contract on the Reactive Network, which passes them on to the vault. They are never sent to the vault itself.

// A signal takes a while to come back to the vault; it is not sent again meanwhile
const IN_FLIGHT_MS = 5 * 60 * 1000;

export type VaultSignal = Signal & { token: Address };

export type Signalling = { chain: Testnet; reactive: Testnet; vault: Address };

const sentAt = new Map<string, number>();
const toldOf = new Set<string>();

// A keeper runs every few seconds, so what can't change by itself is said once
function logOnce(message: string) {
  if (toldOf.has(message)) return;
  toldOf.add(message);
  log(message);
}

async function askedBy({ chain, vault }: Signalling) {
  const read = { address: vault, abi: vaultAbi } as const;
  const [buyNeedsSignal, sellsOnSignal, fallSellBps] = await Promise.all([
    chain.testnet.readContract({ ...read, functionName: "buyNeedsSignal" }),
    chain.testnet.readContract({ ...read, functionName: "sellsOnSignal" }),
    chain.testnet.readContract({ ...read, functionName: "fallSellBps" }),
  ]);
  return { buyNeedsSignal, sellsOnSignal, fallSellBps };
}

async function sendOne(
  signalling: Signalling,
  to: Address,
  token: Address,
  { code, isYes }: Answer
) {
  const { chain, reactive, vault } = signalling;
  const [asOf, , isHeldYes] = await chain.testnet.readContract({
    address: vault,
    abi: vaultAbi,
    functionName: "signalOf",
    args: [token, code],
  });
  const { timestamp } = await chain.testnet.getBlock();
  const held = { asOf, isYes: isHeldYes };
  if (!isSignalDue(held, isYes, timestamp)) return;

  const key = `${vault}:${token}:${code}:${isYes}`;
  const lastSent = sentAt.get(key) ?? 0;
  if (Date.now() - lastSent < IN_FLIGHT_MS) return;

  const value = isYes ? 1n : 0n;
  const isSent = await trySend(reactive, {
    address: to,
    abi: vaultReactiveAbi,
    functionName: "sendSignal",
    args: [token, code, value, timestamp],
  });
  if (!isSent) {
    logOnce(`${vault}: its reactive contract ${to} would not take a signal`);
    return;
  }
  sentAt.set(key, Date.now());
  log(`${vault}: sent signal ${code} = ${value} for ${token}`);
}

async function send(signalling: Signalling, signals: VaultSignal[]) {
  const { chain, vault } = signalling;
  const asked = await askedBy(signalling);
  const toSend = signals.flatMap(signal =>
    answersFor(signal, asked).map(answer => ({ token: signal.token, answer }))
  );
  if (toSend.length === 0) return;

  const to = await chain.testnet.readContract({
    address: vault,
    abi: vaultAbi,
    functionName: "reactive",
  });
  if (to === zeroAddress) {
    logOnce(
      `${vault}: its rules need signals, but it names no reactive contract`
    );
    return;
  }
  for (const { token, answer } of toSend)
    await sendOne(signalling, to, token, answer);
}

// The Reactive Network being down, or the key out of REACT, must not stop what the keeper does on the vault's own chain
export async function sendSignals(
  signalling: Signalling,
  signals: VaultSignal[]
) {
  try {
    await send(signalling, signals);
  } catch (error) {
    log(`${signalling.vault}: signals not sent: ${errorMessage(error)}`);
  }
}
