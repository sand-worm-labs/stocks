import { Injectable, Logger } from "@nestjs/common";
import { type Address, createPublicClient, http, parseEther } from "viem";

import { settings } from "@/config/settings";
import { AccountsService } from "@/features/accounts/accounts.service";
import { verifyDynamicToken } from "@/features/auth/dynamic/dynamic-token";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";
import { TRADE_CHAIN } from "@/features/strategies/trading/trade.constants";

import { type GasChain, type GasTopUp, topUpGas } from "./top-up-gas";

const logger = new Logger("Gas");

// Each claim is 0.0001 ETH, and a test transaction costs a few millionths of one, so two cover a person's first day
const CLAIMS = 2;

// Gives a person's wallet a little Base Sepolia ETH, from Coinbase's faucet, so a test needs no ETH from anywhere else: claiming the test USDC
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
    const { cdpKeyId, cdpKeySecret } = settings().gas;
    if (!cdpKeyId || !cdpKeySecret) return { status: "off" };

    const wallet = address.toLowerCase();
    if (!(await this.isTheirs(userId, wallet, token)))
      throw new StrategyError("That isn't one of your wallets", 404);

    // Asked twice at once (two tabs, a retry), it is one top-up
    const running = this.inFlight.get(wallet);
    const done =
      running ?? this.run(wallet as Address, { cdpKeyId, cdpKeySecret });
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

  private run(
    address: Address,
    keys: { cdpKeyId: string; cdpKeySecret: string }
  ) {
    return topUpGas(
      this.connect(keys),
      address,
      parseEther(settings().gas.minEth)
    );
  }

  private connect({
    cdpKeyId,
    cdpKeySecret,
  }: {
    cdpKeyId: string;
    cdpKeySecret: string;
  }): GasChain {
    const reader = createPublicClient({
      chain: TRADE_CHAIN,
      transport: http(undefined, { retryCount: 3 }),
    });
    return {
      balanceOf: address => reader.getBalance({ address }),
      give: async address => {
        try {
          // Loaded when it is first needed: the SDK is large, and most requests find the wallet has enough and never reach it
          const { CdpClient } = await import("@coinbase/cdp-sdk");
          const cdp = new CdpClient({
            apiKeyId: cdpKeyId,
            apiKeySecret: cdpKeySecret,
          });
          for (let claim = 0; claim < CLAIMS; claim++) {
            const { transactionHash } = await cdp.evm.requestFaucet({
              address,
              network: "base-sepolia",
              token: "eth",
            });
            await reader.waitForTransactionReceipt({ hash: transactionHash });
          }
          return true;
        } catch (error) {
          // The faucet turns away bursts and a wallet that asks too often; what was given before that still counts, and the send is tried anyway
          logger.warn(`The faucet gave no gas: ${String(error)}`);
          return false;
        }
      },
    };
  }
}
