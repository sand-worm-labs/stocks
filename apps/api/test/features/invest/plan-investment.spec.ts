import { decodeFunctionData, erc20Abi } from "viem";

import { planInvestment, type Target } from "@/features/invest/plan-investment";
import { indexBasketAbi } from "@/infrastructure/chain/invest.abi";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";
import type { StockChain } from "@/infrastructure/chain/stock-market";

const ME = "0x1111111111111111111111111111111111111111";
const THEM = "0x2222222222222222222222222222222222222222";
const basket: Target = {
  kind: "etf",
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
