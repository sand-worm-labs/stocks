import { decodeFunctionData, erc20Abi } from "viem";

import { planInvestment, type Target } from "@/features/invest/plan-investment";
import { readVault } from "@/features/invest/private-vault";
import {
  indexBasketAbi,
  strategyVaultAbi,
} from "@/infrastructure/chain/invest.abi";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";
import type { StockChain } from "@/infrastructure/chain/stock-market";

const ME = "0x1111111111111111111111111111111111111111";
const THEM = "0x2222222222222222222222222222222222222222";
const basket: Target = {
  kind: "basket",
  address: "0x3333333333333333333333333333333333333333",
  stockCount: 3,
};

// A chain that answers what it is told to
function chainWith(
  answers: Record<string, unknown>,
  { balance = 500_000_000n, allowance = 0n } = {}
) {
  const client = {
    readContract: async ({ functionName }: { functionName: string }) =>
      answers[functionName],
  } as unknown as InvestClient;
  const chain = {
    balance: async () => balance,
    allowance: async () => allowance,
  } as unknown as StockChain;
  return { client, chain };
}

const open = { isPrivate: false, curator: THEM, totalDeposited: 0n };
const invest = { action: "invest", wallet: ME, amount: 100 } as const;

describe("planning an investment", () => {
  it("allows the USDC and then puts it in the basket's queue", async () => {
    const { client, chain } = chainWith(open);
    const { calls } = await planInvestment(client, chain, basket, invest);

    const approval = decodeFunctionData({
      abi: erc20Abi,
      data: calls[0]!.data,
    });
    expect(approval.args).toEqual([basket.address, 100_000_000n]);
    const deposit = decodeFunctionData({
      abi: indexBasketAbi,
      data: calls[1]!.data,
    });
    expect(deposit.functionName).toBe("requestDeposit");
  });

  it("refuses what the basket would turn down", async () => {
    const full = chainWith({ ...open, totalDeposited: 950_000_000n });
    await expect(
      planInvestment(full.client, full.chain, basket, invest)
    ).rejects.toThrow("takes 50 more USDC");

    const closed = chainWith({ ...open, isPrivate: true });
    await expect(
      planInvestment(closed.client, closed.chain, basket, invest)
    ).rejects.toThrow("private basket");

    const poor = chainWith(open, { balance: 1_000_000n });
    await expect(
      planInvestment(poor.client, poor.chain, basket, invest)
    ).rejects.toThrow("holds 1 test USDC");
  });

  it("takes every stock out at once when leaving a basket", async () => {
    const { client, chain } = chainWith({ balanceOf: 10_000_000n });
    const { calls } = await planInvestment(client, chain, basket, {
      action: "leave",
      wallet: ME,
      share: 0.5,
    });
    const redeem = decodeFunctionData({
      abi: indexBasketAbi,
      data: calls[0]!.data,
    });
    expect(redeem.args).toEqual([5_000_000n, 3n]);
  });
});

describe("planning for a private vault", () => {
  const vault: Target = { ...basket, kind: "vault" };
  // Worth 900 USDC of a 1,000 budget
  const mine = {
    owner: ME,
    totalValue: 900_000_000n,
    stockCount: 0n,
    balanceOf: 900_000_000n,
    rules: [1_000_000_000n],
  };

  it("allows the USDC and deposits it", async () => {
    const { client, chain } = chainWith(mine);
    const { calls } = await planInvestment(client, chain, vault, invest);

    const deposit = decodeFunctionData({
      abi: strategyVaultAbi,
      data: calls[1]!.data,
    });
    expect(deposit.functionName).toBe("deposit");
    expect(deposit.args).toEqual([100_000_000n]);
  });

  it("refuses another wallet, and money over the budget", async () => {
    const theirs = chainWith({ ...mine, owner: THEM });
    await expect(
      planInvestment(theirs.client, theirs.chain, vault, invest)
    ).rejects.toThrow("the wallet that made this vault");

    const { client, chain } = chainWith(mine);
    await expect(
      planInvestment(client, chain, vault, { ...invest, amount: 101 })
    ).rejects.toThrow("takes 100 more USDC");
  });

  it("takes everything out to the owner's wallet", async () => {
    const { client, chain } = chainWith(mine);
    const { calls } = await planInvestment(client, chain, vault, {
      action: "leave",
      wallet: ME,
      share: 1,
    });
    const out = decodeFunctionData({
      abi: strategyVaultAbi,
      data: calls[0]!.data,
    });
    expect(out.functionName).toBe("withdrawPart");
    expect(out.args).toEqual([1_000_000_000n, 1_000_000_000n, ME]);
  });
});

describe("what a vault is holding back for its owner's OK", () => {
  const rules = (isAsking: boolean) => [0n, 0, 0n, 0, 0, 0, 0, 0, isAsking];
  const holding = {
    totalValue: 100_000_000n,
    stockCount: 2n,
    stockList: THEM,
    balanceOf: 100_000_000n,
    owed: 50_000_000n,
    approvedToBuy: 0n,
  };
  const toAllow = async (answers: Record<string, unknown>) => {
    const { client } = chainWith({ ...holding, ...answers });
    const vault = await readVault(client, basket.address);
    return vault.toAllow;
  };

  it("is all that is owed to the stocks until as much is allowed", async () => {
    expect(await toAllow({ rules: rules(true) })).toBe(100);
    expect(
      await toAllow({ rules: rules(true), approvedToBuy: 100_000_000n })
    ).toBe(0);
  });

  it("is nothing for a vault that doesn't ask", async () => {
    expect(await toAllow({ rules: rules(false) })).toBe(0);
  });
});
