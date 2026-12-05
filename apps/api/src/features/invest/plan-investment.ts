import { type Address, encodeFunctionData, erc20Abi, parseUnits } from "viem";

import { asUsdc, leastShares, sharesOf } from "@/features/money/shares";
import {
  TEST_MARKET,
  TRADE_CHAIN,
} from "@/features/strategies/trading/trade.constants";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import {
  indexBasketAbi,
  strategyFundAbi,
  strategyVaultAbi,
} from "@/infrastructure/chain/invest.abi";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";
import type { StockChain } from "@/infrastructure/chain/stock-market";

import { type Call, refuse, sameAddress } from "./call";
import {
  DEPOSIT_CEILING_USDC,
  INVEST_ACTION,
  LEAST_SHARES_BPS,
  OFFER_KIND,
  type OfferKind,
} from "./invest.constants";
import type { InvestRequest } from "./invest.schema";
import { readVault } from "./private-vault";
import { readDeposits, readFund } from "./read-position";

export type Target = {
  kind: OfferKind;
  address: Address;
  stockCount: number;
};

type Making = {
  client: InvestClient;
  chain: StockChain;
  target: Target;
  wallet: Address;
};

// The USDC the contract is allowed to take, asked for only when it isn't already
async function approvalFor(
  { chain, target, wallet }: Making,
  amount: bigint
): Promise<Call[]> {
  const balance = await chain.balance(TEST_MARKET.usdc, wallet);
  if (balance < amount)
    refuse(`Your wallet holds ${asUsdc(balance)} test USDC`);
  const allowed = await chain.allowance(
    TEST_MARKET.usdc,
    wallet,
    target.address
  );
  if (allowed >= amount) return [];
  const data = encodeFunctionData({
    abi: erc20Abi,
    functionName: "approve",
    args: [target.address, amount],
  });
  return [{ label: "Allow the USDC", to: TEST_MARKET.usdc, data }];
}

async function investInBasket(making: Making, amount: bigint): Promise<Call[]> {
  const { client, target, wallet } = making;
  const read = { address: target.address, abi: indexBasketAbi } as const;
  const [isPrivate, curator, total] = await Promise.all([
    client.readContract({ ...read, functionName: "isPrivate" }),
    client.readContract({ ...read, functionName: "curator" }),
    client.readContract({ ...read, functionName: "totalDeposited" }),
  ]);
  if (isPrivate && !sameAddress(curator, wallet))
    refuse(`Only ${curator} can put money into this private basket`);
  const room = DEPOSIT_CEILING_USDC - asUsdc(total);
  if (asUsdc(amount) > room)
    refuse(
      `This basket takes ${room} more USDC: ${DEPOSIT_CEILING_USDC} in all until it is audited`
    );

  const approval = await approvalFor(making, amount);
  const data = encodeFunctionData({
    abi: indexBasketAbi,
    functionName: "requestDeposit",
    args: [amount],
  });
  return [...approval, { label: "Put the money in", to: target.address, data }];
}

// A contract whose rules cap one buy refuses a larger deposit, so it is said before anything is signed. One made before there was such a rule
// has nothing to ask.
async function checkPerBuy(
  client: InvestClient,
  vault: Address,
  amount: bigint
) {
  const most = await client
    .readContract({
      address: vault,
      abi: strategyVaultAbi,
      functionName: "maxPerBuy",
    })
    .catch(() => 0n);
  if (most && amount > most)
    refuse(`Its rules take at most ${asUsdc(most)} USDC at a time`);
}

async function investInFund(making: Making, amount: bigint): Promise<Call[]> {
  const { client, target } = making;
  const vault = await client.readContract({
    address: target.address,
    abi: strategyFundAbi,
    functionName: "vault",
  });
  await checkPerBuy(client, vault, amount);
  const { value, supply } = await readFund(client, target.address);
  if (value === undefined)
    return refuse(
      "A price in it can't be trusted just now. Try again in a while",
      503
    );
  const least = leastShares(amount, supply, value, LEAST_SHARES_BPS);
  const approval = await approvalFor(making, amount);
  const data = encodeFunctionData({
    abi: strategyFundAbi,
    functionName: "invest",
    args: [amount, least],
  });
  return [...approval, { label: "Invest", to: target.address, data }];
}

// A private vault takes money from the wallet that made it and no other
async function ownedVault({ client, target, wallet }: Making) {
  const read = { address: target.address, abi: strategyVaultAbi } as const;
  const owner = await client.readContract({ ...read, functionName: "owner" });
  if (!sameAddress(owner, wallet))
    refuse(`Connect ${owner}, the wallet that made this vault`);
}

async function investInVault(making: Making, amount: bigint): Promise<Call[]> {
  const { client, target } = making;
  await ownedVault(making);
  const { value } = await readVault(client, target.address);
  if (value === undefined)
    return refuse(
      "A price in it can't be trusted just now. Try again in a while",
      503
    );
  const [budget] = await client.readContract({
    address: target.address,
    abi: strategyVaultAbi,
    functionName: "rules",
  });
  if (value + amount > budget) {
    const room = budget > value ? asUsdc(budget - value) : 0;
    refuse(`This vault takes ${room} more USDC under its budget`);
  }
  await checkPerBuy(client, target.address, amount);

  const approval = await approvalFor(making, amount);
  const data = encodeFunctionData({
    abi: strategyVaultAbi,
    functionName: "deposit",
    args: [amount],
  });
  return [...approval, { label: "Put the money in", to: target.address, data }];
}

// The OK a vault waits for before it buys, when its strategy says to ask first
async function approveVault(making: Making, amount: bigint): Promise<Call[]> {
  const { client, target } = making;
  if (target.kind !== OFFER_KIND.vault)
    refuse("Only a private vault asks before buying");
  await ownedVault(making);
  const [, , , , , , , , isAsking] = await client.readContract({
    address: target.address,
    abi: strategyVaultAbi,
    functionName: "rules",
  });
  if (!isAsking) refuse("This vault doesn't ask before buying");

  const data = encodeFunctionData({
    abi: strategyVaultAbi,
    functionName: "approveBuying",
    args: [amount],
  });
  return [{ label: "Allow buying", to: target.address, data }];
}

// The vault has no shares: the owner takes a part of everything it holds
async function leaveVault(making: Making, share: number): Promise<Call[]> {
  const { client, target, wallet } = making;
  await ownedVault(making);
  const { hasMoney } = await readVault(client, target.address);
  if (!hasMoney) refuse("There is nothing in it");

  const whole = 1_000_000_000n;
  const part = sharesOf(whole, share);
  const data = encodeFunctionData({
    abi: strategyVaultAbi,
    functionName: "withdrawPart",
    args: [part, whole, wallet],
  });
  return [{ label: "Take it out", to: target.address, data }];
}

// A basket's deposits that a round has priced, or has not yet, one call for each
async function settle(
  { client, target, wallet }: Making,
  action: typeof INVEST_ACTION.claim | typeof INVEST_ACTION.cancel
): Promise<Call[]> {
  if (target.kind === OFFER_KIND.fund)
    refuse("A fund hands over its shares at once");
  if (target.kind === OFFER_KIND.vault)
    refuse("A vault has no shares to collect");
  const deposits = await readDeposits(client, target.address, wallet);
  const isClaim = action === INVEST_ACTION.claim;
  const wanted = deposits.filter(({ isPriced }) => isPriced === isClaim);
  if (!wanted.length)
    refuse(isClaim ? "No shares to collect yet" : "Nothing is waiting");

  return wanted.map(({ epoch, amount }) => ({
    label: isClaim ? "Collect your shares" : "Take the money back",
    to: target.address,
    data: isClaim
      ? encodeFunctionData({
          abi: indexBasketAbi,
          functionName: "claim",
          args: [epoch],
        })
      : encodeFunctionData({
          abi: indexBasketAbi,
          functionName: "cancelDeposit",
          args: [epoch, amount],
        }),
  }));
}

// Leaving pays the person's part of everything held, in the stocks themselves and any USDC
async function leave(
  { client, target, wallet }: Making,
  share: number
): Promise<Call[]> {
  const isFund = target.kind === OFFER_KIND.fund;
  const held = await client.readContract({
    address: target.address,
    abi: indexBasketAbi,
    functionName: "balanceOf",
    args: [wallet],
  });
  const shares = sharesOf(held, share);
  if (shares === 0n) refuse("You hold no shares of it");

  const data = isFund
    ? encodeFunctionData({
        abi: strategyFundAbi,
        functionName: "leave",
        args: [shares],
      })
    : encodeFunctionData({
        abi: indexBasketAbi,
        functionName: "redeem",
        args: [shares, BigInt(target.stockCount)],
      });
  return [{ label: "Take it out", to: target.address, data }];
}

// The transactions the person's wallet has to send, in order. Nothing is sent or recorded here: the chain is the record.
export async function planInvestment(
  client: InvestClient,
  chain: StockChain,
  target: Target,
  request: InvestRequest
) {
  const wallet = request.wallet as Address;
  const making = { client, chain, target, wallet };
  const isVault = target.kind === OFFER_KIND.vault;
  const plan = async () => {
    if (request.action === INVEST_ACTION.leave)
      return isVault
        ? leaveVault(making, request.share)
        : leave(making, request.share);
    if (
      request.action === INVEST_ACTION.claim ||
      request.action === INVEST_ACTION.cancel
    )
      return settle(making, request.action);
    const amount = parseUnits(
      request.amount.toFixed(USDC_DECIMALS),
      USDC_DECIMALS
    );
    if (request.action === INVEST_ACTION.approve)
      return approveVault(making, amount);
    if (isVault) return investInVault(making, amount);
    return target.kind === OFFER_KIND.fund
      ? investInFund(making, amount)
      : investInBasket(making, amount);
  };
  const calls = await plan();
  return { chainId: TRADE_CHAIN.id, calls };
}
