import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import {
  type Address,
  createPublicClient,
  createWalletClient,
  type Hex,
  http,
  parseEther,
  publicActions,
} from "viem";
import { nonceManager, privateKeyToAccount } from "viem/accounts";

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

// How often every kept wallet is looked at again
const SWEEP_MS = 10 * 60 * 1000;

// Gives a person's wallet a little Base Sepolia ETH, so a test needs no ETH from anywhere else: claiming the test USDC and every trade after it
// are paid for in it. It comes from the app's own wallet, or from Coinbase's faucet when that wallet is dry or not set up. Only for a wallet
// that is the person's own, and only while it holds too little.
@Injectable()
export class GasService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private sweepTimer?: NodeJS.Timeout;
  private sweep?: Promise<void>;
  private readonly inFlight = new Map<string, Promise<GasTopUp>>();
  private coinbaseFaucet?: ReturnType<typeof createCoinbaseFaucet>;

  constructor(private readonly accounts: AccountsService) {}

  // Not awaited: each top-up waits for its transaction to land, which would hold up the start
  onApplicationBootstrap() {
    void this.topUpEveryone();
    this.sweepTimer = setInterval(() => void this.topUpEveryone(), SWEEP_MS);
    this.sweepTimer.unref();
  }

  onApplicationShutdown() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  // Gives gas to every wallet people have signed in with that has too little, so it reaches those who haven't been back and those a
  // top-up failed for. A sweep still going when the next is due is left to finish.
  topUpEveryone() {
    this.sweep ??= this.sweepWallets()
      .catch((error: unknown) => logger.error(`No gas sweep: ${String(error)}`))
      .finally(() => (this.sweep = undefined));
    return this.sweep;
  }

  // One wallet at a time, so the faucet isn't asked in a burst. One that fails doesn't hold up the rest.
  private async sweepWallets() {
    const { walletKey, coinbase } = settings().gas;
    if (!walletKey && !coinbase) return;

    const wallets = await this.accounts.everyWallet(TRADE_CHAIN.id);
    const count = { enough: 0, sent: 0, limited: 0 };
    for (const wallet of wallets) {
      const status = await this.topUp(wallet).catch((error: unknown) => {
        logger.warn(`No gas for ${wallet}: ${String(error)}`);
        return "limited" as const;
      });
      count[status] += 1;
    }
    if (count.sent || count.limited)
      logger.log(
        `Gas sweep of ${wallets.length} wallet(s): ${count.sent} sent, ${count.limited} still without`
      );
  }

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
    if (!vouched?.wallets.includes(wallet)) return false;
    // Kept now, so the sweep reaches it even if this top-up fails and they don't come back
    await this.accounts.ensure(userId, [wallet], TRADE_CHAIN.id);
    return true;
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
      // Counts the nonces here, so two top-ups at once don't send with the same one
      account: privateKeyToAccount(walletKey, { nonceManager }),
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

  // One request is only 0.0001 ETH, less than the default GAS_MIN_ETH: a stopgap until the app wallet is funded again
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
