import { Injectable, Logger } from "@nestjs/common";
import {
  type Address,
  createPublicClient,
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
import {
  type CoinbaseKeys,
  createCoinbaseFaucet,
} from "@/infrastructure/coinbase-faucet/coinbase-faucet";

import {
  type GasChain,
  type GasSource,
  type GasTopUp,
  topUpGas,
} from "./top-up-gas";

const logger = new Logger("Gas");

// Gives a person's wallet a little Base Sepolia ETH, so a test needs no ETH from anywhere else: claiming the test USDC and every trade after it
// are paid for in it. It comes from the app's own wallet, or from Coinbase's faucet when that wallet is dry or not set up. Only for a wallet
// that is the person's own, and only while it holds too little.
@Injectable()
export class GasService {
  private readonly inFlight = new Map<string, Promise<GasTopUp>>();
  private coinbaseFaucet?: ReturnType<typeof createCoinbaseFaucet>;

  constructor(private readonly accounts: AccountsService) {}

  async ensure(
    userId: string,
    address: string,
    token?: string
  ): Promise<{ status: GasTopUp | "off" }> {
    const { walletKey, coinbase } = settings().gas;
    if (!walletKey && !coinbase) return { status: "off" };

    const wallet = address.toLowerCase();
    if (!(await this.isTheirs(userId, wallet, token)))
      throw new StrategyError("That isn't one of your wallets", 404);

    return { status: await this.topUp(wallet) };
  }

  // Starts a top-up for each wallet someone has just signed in with, so their first transaction finds gas already there. Dynamic has just
  // vouched for these wallets, so there is nothing more to check. Sign-in doesn't wait: a top-up waits for its transaction to land.
  afterSignIn(wallets: string[]) {
    const { walletKey, coinbase } = settings().gas;
    if (!walletKey && !coinbase) return;

    for (const address of wallets) {
      const wallet = address.toLowerCase();
      this.topUp(wallet).catch((error: unknown) =>
        logger.warn(`No gas for ${wallet} at sign-in: ${String(error)}`)
      );
    }
  }

  // Asked twice at once (two tabs, a retry, sign-in and a first transaction), it is one top-up
  private topUp(wallet: string) {
    const running = this.inFlight.get(wallet);
    if (running) return running;

    const done = this.run(wallet as Address);
    this.inFlight.set(wallet, done);
    void done
      .finally(() => this.inFlight.delete(wallet))
      .catch(() => undefined);
    return done;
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

  private run(address: Address) {
    const min = parseEther(settings().gas.minEth);
    return topUpGas(this.connect(min), address, min);
  }

  // The app wallet is tried first, as it is ours and has no daily limit
  private connect(min: bigint): GasChain {
    const { walletKey, coinbase } = settings().gas;
    const client = createPublicClient({
      chain: TRADE_CHAIN,
      transport: http(undefined, { retryCount: 3 }),
    });
    const confirm = (hash: Hex) => client.waitForTransactionReceipt({ hash });
    const sources: GasSource[] = [];
    if (walletKey) sources.push(this.fromAppWallet(walletKey, min));
    if (coinbase) sources.push(this.fromCoinbase(coinbase, confirm));
    return {
      balanceOf: address => client.getBalance({ address }),
      sources,
    };
  }

  private fromAppWallet(walletKey: Hex, min: bigint): GasSource {
    const client = createWalletClient({
      account: privateKeyToAccount(walletKey),
      chain: TRADE_CHAIN,
      transport: http(undefined, { retryCount: 3 }),
    }).extend(publicActions);
    return async address => {
      try {
        // Twice the least a wallet should hold: a test transaction costs a few millionths of an ETH, so it lasts many of them
        const hash = await client.sendTransaction({
          to: address,
          value: min * 2n,
        });
        await client.waitForTransactionReceipt({ hash });
        return true;
      } catch (error) {
        // Most often the app's wallet has run dry, and needs Base Sepolia ETH sent to it
        logger.warn(`The app wallet gave no gas: ${String(error)}`);
        return false;
      }
    };
  }

  // One request is 0.0001 ETH, twice the GAS_MIN_ETH it is set to by default, so one is enough
  private fromCoinbase(
    keys: CoinbaseKeys,
    confirm: (hash: Hex) => Promise<unknown>
  ): GasSource {
    this.coinbaseFaucet ??= createCoinbaseFaucet(keys);
    const request = this.coinbaseFaucet;
    return async address => {
      try {
        const hash = await request(address);
        await confirm(hash);
        return true;
      } catch (error) {
        // Most often Coinbase's daily limit for the address or for our key
        logger.warn(`Coinbase's faucet gave no gas: ${String(error)}`);
        return false;
      }
    };
  }
}
