import { type Address, erc20Abi } from "viem";

import { asUsdc } from "@/features/money/shares";
import {
  TEST_MARKET,
  TRADE_CHAIN,
} from "@/features/strategies/trading/trade.constants";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import { strategyVaultAbi } from "@/infrastructure/chain/invest.abi";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";
import type { StockChain } from "@/infrastructure/chain/stock-market";
import { STRATEGY_VAULT_BYTECODE } from "@/infrastructure/chain/strategy-vault.bytecode";

import type { Call } from "./call";
import type { InvestMarket } from "./invest.constants";
import { throughMaker } from "./make-through-maker";
import {
  notCarried,
  setupsOf,
  vaultMoreRules,
  vaultRules,
  vaultStocks,
} from "./vault-terms";

// The one transaction that makes the vault, from the person's wallet, which makes them its only owner. The keeper may trade within the
// rules and can't take money out.
export async function planVault(
  client: InvestClient,
  chain: StockChain,
  market: InvestMarket,
  record: StrategyRecord,
  wallet: Address
) {
  const stocks = vaultStocks(record);
  const rules = vaultRules(record.rules, stocks.length);
  const moreRules = vaultMoreRules(record.rules, stocks);
  const setups = await setupsOf(client, chain, market, stocks);
  const made = throughMaker(market, {
    functionName: "makeVault",
    abi: strategyVaultAbi,
    bytecode: STRATEGY_VAULT_BYTECODE,
    args: [
      wallet,
      market.callbackProxy,
      TEST_MARKET.usdc,
      market.keeper,
      rules,
      setups,
      moreRules,
    ],
    details: { ref: record.id, name: record.name, stocks, rules: record.rules },
  });
  const calls: Call[] = [{ label: "Make the vault", ...made }];
  return {
    chainId: TRADE_CHAIN.id,
    calls,
    stocks,
    mostUsdc: Number(rules.budget) / 10 ** USDC_DECIMALS,
    notCarried: notCarried(record.rules, stocks),
  };
}

// The USDC a vault that asks before buying is holding back until its owner says yes: nothing once they have allowed as much, or for a vault
// that doesn't ask
async function readToAllow(
  client: InvestClient,
  address: Address,
  stocks: Address[]
) {
  const read = { address, abi: strategyVaultAbi } as const;
  const [, , , , , , , , isAsking] = await client.readContract({
    ...read,
    functionName: "rules",
  });
  if (!isAsking) return 0;

  const amounts = await Promise.all(
    stocks.map(token =>
      client.readContract({ ...read, functionName: "owed", args: [token] })
    )
  );
  const owed = amounts.reduce((total, amount) => total + amount, 0n);
  const allowed = await client.readContract({
    ...read,
    functionName: "approvedToBuy",
  });
  return owed > allowed ? asUsdc(owed) : 0;
}

// What the vault holds. It refuses to be valued while a pool's price can't be trusted, so whether it holds anything is read from the
// balances themselves: the owner can always take it out.
export async function readVault(client: InvestClient, address: Address) {
  const read = { address, abi: strategyVaultAbi } as const;
  const balanceOf = (token: Address) =>
    client.readContract({
      address: token,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [address],
    });
  const [value, count] = await Promise.all([
    client
      .readContract({ ...read, functionName: "totalValue" })
      .catch(() => undefined),
    client.readContract({ ...read, functionName: "stockCount" }),
  ]);
  const stocks = await Promise.all(
    Array.from({ length: Number(count) }, (_, position) =>
      client.readContract({
        ...read,
        functionName: "stockList",
        args: [BigInt(position)],
      })
    )
  );
  const balances = await Promise.all(
    [TEST_MARKET.usdc, ...stocks].map(balanceOf)
  );
  const hasMoney = balances.some(balance => balance > 0n);
  const worth = value === undefined ? undefined : asUsdc(value);
  // A vault made before it kept what is owed to each stock can't say, and has nothing to allow
  const toAllow = await readToAllow(client, address, stocks).catch(() => 0);
  return { value, worth, hasMoney, toAllow };
}
