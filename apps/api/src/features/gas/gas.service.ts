import { Injectable, Logger } from "@nestjs/common";
import {
  type Address,
  createPublicClient,
  createWalletClient,
  type Hex,
  http,
  parseEther,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { settings } from "@/config/settings";
import { AccountsService } from "@/features/accounts/accounts.service";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";
import { TRADE_CHAIN } from "@/features/strategies/trading/trade.constants";

import { type GasChain, type GasTopUp, topUpGas } from "./top-up-gas";

const logger = new Logger("Gas");

// Gives a person's wallet a little Base Sepolia ETH, from a wallet of ours, so a test needs no ETH from anywhere else: claiming the test USDC
// and every trade after it are paid for in it. Only for a wallet that is the person's own, and only while it holds too little.
@Injectable()
export class GasService {
  private readonly inFlight = new Map<string, Promise<GasTopUp>>();
  // One send at a time from the tank, so two people at once don't use the same nonce
  private turn: Promise<unknown> = Promise.resolve();

  constructor(private readonly accounts: AccountsService) {}

  async ensure(
    userId: string,
    address: string
  ): Promise<{ status: GasTopUp | "off" }> {
    const { tankKey } = settings().gas;
    if (!tankKey) return { status: "off" };

    const wallets = await this.accounts.wallets(userId, TRADE_CHAIN.id);
    const wallet = address.toLowerCase();
    if (!wallets.includes(wallet))
      throw new StrategyError("That isn't one of your wallets", 404);

    // Asked twice at once (two tabs, a retry), it is one top-up
    const running = this.inFlight.get(wallet);
    const done = running ?? this.run(wallet as Address, tankKey);
    if (!running) {
      this.inFlight.set(wallet, done);
      void done
        .finally(() => this.inFlight.delete(wallet))
        .catch(() => undefined);
    }
    return { status: await done };
  }

  private run(address: Address, tankKey: Hex) {
    const { minEth, dripEth } = settings().gas;
    const result = topUpGas(this.connect(tankKey), address, {
      min: parseEther(minEth),
      drip: parseEther(dripEth),
    });
    return result.then(status => {
      if (status === "empty")
        logger.error("The gas tank is empty: fund it with Base Sepolia ETH");
      return status;
    });
  }

  private connect(tankKey: Hex): GasChain {
    const account = privateKeyToAccount(tankKey);
    const transport = http(undefined, { retryCount: 3 });
    const reader = createPublicClient({ chain: TRADE_CHAIN, transport });
    const writer = createWalletClient({
      account,
      chain: TRADE_CHAIN,
      transport,
    });
    return {
      balanceOf: address => reader.getBalance({ address }),
      tankBalance: () => reader.getBalance({ address: account.address }),
      send: (to, value) => {
        const sent = this.turn.then(async () => {
          const hash = await writer.sendTransaction({ to, value });
          await reader.waitForTransactionReceipt({ hash });
        });
        this.turn = sent.catch(() => undefined);
        return sent;
      },
    };
  }
}
