import { Injectable, Logger } from "@nestjs/common";
import {
  type Address,
  createWalletClient,
  type Hex,
  http,
  parseEther,
  publicActions,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { settings } from "@/config/settings";
import { AccountsService } from "@/features/accounts/accounts.service";
import { verifyDynamicToken } from "@/features/auth/dynamic/dynamic-token";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";
import { TRADE_CHAIN } from "@/features/strategies/trading/trade.constants";

import { type GasChain, type GasTopUp, topUpGas } from "./top-up-gas";

const logger = new Logger("Gas");

// Gives a person's wallet a little Base Sepolia ETH from the app's own wallet, so a test needs no ETH from anywhere else: claiming the test USDC
// and every trade after it are paid for in it. Only for a wallet that is the person's own, and only while it holds too little.
@Injectable()
export class GasService {
  private readonly inFlight = new Map<string, Promise<GasTopUp>>();

  constructor(private readonly accounts: AccountsService) {}

  async ensure(
    userId: string,
    address: string,
    token?: string
  ): Promise<{ status: GasTopUp | "off" }> {
    const { walletKey } = settings().gas;
    if (!walletKey) return { status: "off" };

    const wallet = address.toLowerCase();
    if (!(await this.isTheirs(userId, wallet, token)))
      throw new StrategyError("That isn't one of your wallets", 404);

    // Asked twice at once (two tabs, a retry), it is one top-up
    const running = this.inFlight.get(wallet);
    const done = running ?? this.run(wallet as Address, walletKey);
    if (!running) {
      this.inFlight.set(wallet, done);
      void done
        .finally(() => this.inFlight.delete(wallet))
        .catch(() => undefined);
    }
    return { status: await done };
  }

  // A wallet the person has signed in with, or one Dynamic vouches for in the token it has now. A new email or Google sign-in is made its wallet
  // just after it signs in, so the wallet isn't among those kept yet, and the first transaction it sends is the one that needs the gas.
  private async isTheirs(userId: string, wallet: string, token?: string) {
    const kept = await this.accounts.wallets(userId, TRADE_CHAIN.id);
    if (kept.includes(wallet)) return true;

    const environmentId = settings().auth.dynamicEnvironmentId;
    if (!token || !environmentId) return false;
    const vouched = await verifyDynamicToken(token, environmentId).catch(
      () => undefined
    );
    return vouched?.wallets.includes(wallet) ?? false;
  }

  private run(address: Address, walletKey: Hex) {
    const min = parseEther(settings().gas.minEth);
    return topUpGas(this.connect(walletKey, min), address, min);
  }

  private connect(walletKey: Hex, min: bigint): GasChain {
    const client = createWalletClient({
      account: privateKeyToAccount(walletKey),
      chain: TRADE_CHAIN,
      transport: http(undefined, { retryCount: 3 }),
    }).extend(publicActions);
    return {
      balanceOf: address => client.getBalance({ address }),
      give: async address => {
        try {
          // Twice the least a wallet should hold: a test transaction costs a few millionths of an ETH, so it lasts many of them
          const hash = await client.sendTransaction({ to: address, value: min * 2n });
          await client.waitForTransactionReceipt({ hash });
          return true;
        } catch (error) {
          // Most often the app's wallet has run dry, and needs Base Sepolia ETH sent to it
          logger.warn(`The app wallet gave no gas: ${String(error)}`);
          return false;
        }
      },
    };
  }
}
