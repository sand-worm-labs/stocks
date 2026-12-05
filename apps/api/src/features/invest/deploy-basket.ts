import {
  type Address,
  encodeFunctionData,
  type Hex,
  parseAbi,
  parseEventLogs,
  zeroAddress,
} from "viem";

import type { Weighting } from "@/features/baskets/basket.constants";
import { draftRef } from "@/features/baskets/deployed-ref";
import type { Basket } from "@/features/baskets/entities/basket.entity";
import { marketSymbol } from "@/features/money/venue-prices";
import { TRADE_CHAIN } from "@/features/strategies/trading/trade.constants";
import { basketFactoryAbi } from "@/infrastructure/chain/invest.abi";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";
import type { StockChain } from "@/infrastructure/chain/stock-market";

import { type Call, refuse, sameAddress } from "./call";
import {
  BASKET_SETTINGS,
  type InvestMarket,
  MAX_DEPLOY_STOCKS,
} from "./invest.constants";

// The contract's numbers for the three weightings the app offers (BasketWeighting in apps/contracts)
const WEIGHTING_ID: Record<Weighting, number> = {
  equal: 0,
  liquidity: 1,
  custom: 4,
};
const WEIGHT_SCALE = 1_000_000;

const basketMadeAbi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function stockCount() view returns (uint256)",
  "function stockAt(uint256 position) view returns (address)",
  "function weighting() view returns (uint8)",
  "function isPrivate() view returns (bool)",
  "function keeper() view returns (address)",
]);

async function tokensOf(chain: StockChain, basket: Basket) {
  const tokens = await chain.tokens();
  const found = basket.stocks.map(({ symbol }) => ({
    symbol,
    token: tokens.get(marketSymbol(symbol)),
  }));
  const missing = found.filter(({ token }) => !token);
  if (missing.length)
    refuse(
      `The test market has no ${missing.map(({ symbol }) => symbol).join(", ")}. Take it out to deploy`
    );
  return found.map(({ token }) => token!);
}

function checkDeployable(basket: Basket) {
  if (basket.stocks.length > MAX_DEPLOY_STOCKS)
    refuse(
      `A basket of up to ${MAX_DEPLOY_STOCKS} stocks can be deployed for now`
    );
}

export async function planBasketDeploy(
  chain: StockChain,
  market: InvestMarket,
  basket: Basket,
  wallet: Address
) {
  checkDeployable(basket);
  const stocks = await tokensOf(chain, basket);
  const customWeights =
    basket.weighting === "custom"
      ? basket.stocks.map(({ weight }) =>
          BigInt(Math.round((weight ?? 0) * WEIGHT_SCALE))
        )
      : [];
  const settings = {
    ...BASKET_SETTINGS,
    name: basket.name,
    symbol: basket.symbol,
    curator: wallet,
    keeper: market.keeper,
    weighting: WEIGHTING_ID[basket.weighting],
    readings: zeroAddress,
    isPrivate: basket.visibility === "private",
  };
  const data = encodeFunctionData({
    abi: basketFactoryAbi,
    functionName: "create",
    args: [settings, stocks, customWeights, draftRef(basket.id)],
  });
  const calls: Call[] = [
    { label: "Deploy the basket", to: market.basketFactory, data },
  ];
  return { chainId: TRADE_CHAIN.id, calls };
}

// The address of the basket a transaction made, once the contract is checked to be what the draft says
export async function confirmBasketDeploy(
  client: InvestClient,
  chain: StockChain,
  market: InvestMarket,
  basket: Basket,
  wallet: Address,
  hash: Hex
): Promise<Address> {
  checkDeployable(basket);
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") refuse("The network turned it down");

  const fromFactory = receipt.logs.filter(({ address }) =>
    sameAddress(address, market.basketFactory)
  );
  const [made] = parseEventLogs({ abi: basketFactoryAbi, logs: fromFactory });
  const isThisDraft = made?.args.ref === draftRef(basket.id);
  if (!made || !isThisDraft || !sameAddress(made.args.curator, wallet))
    return refuse("That transaction didn't make a basket from your wallet");

  const address = made.args.basket;
  const read = { address, abi: basketMadeAbi } as const;
  const [name, symbol, count, weighting, isPrivate, keeper] = await Promise.all(
    [
      client.readContract({ ...read, functionName: "name" }),
      client.readContract({ ...read, functionName: "symbol" }),
      client.readContract({ ...read, functionName: "stockCount" }),
      client.readContract({ ...read, functionName: "weighting" }),
      client.readContract({ ...read, functionName: "isPrivate" }),
      client.readContract({ ...read, functionName: "keeper" }),
    ]
  );
  const stocks = await Promise.all(
    basket.stocks.map((_, position) =>
      client.readContract({
        ...read,
        functionName: "stockAt",
        args: [BigInt(position)],
      })
    )
  );
  const wanted = await tokensOf(chain, basket);
  const isTheDraft =
    name === basket.name &&
    symbol === basket.symbol &&
    Number(count) === basket.stocks.length &&
    weighting === WEIGHTING_ID[basket.weighting] &&
    isPrivate === (basket.visibility === "private") &&
    sameAddress(keeper, market.keeper) &&
    wanted.every((token, i) => sameAddress(token, stocks[i]!));
  if (!isTheDraft) refuse("That basket isn't the one in this draft");
  return address;
}
