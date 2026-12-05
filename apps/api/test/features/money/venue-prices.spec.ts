import { parseUnits } from "viem";

import {
  readPoolPrices,
  priceStocks,
  toValuedRecord,
  listWalletSymbols,
} from "@/features/money/venue-prices";
import { computeStanding } from "@/features/money/standing";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { fakeChain } from "../../support/fake-chain";

const at = "2026-11-30T15:11:21.000Z";
const buy = (symbol: string, units: number) => ({
  kind: "buy" as const,
  symbol,
  units,
  price: 25 / units,
  usdc: -25,
  at,
});

// The purchase that showed +186%: 100 USDC across four stocks, 25 of them into SNDKc, whose test pool was priced at the share (85) while the
// real token, standing for 8 shares since a split, traded at 716
const buys = [
  buy("SNDKc", 0.29286165),
  buy("TTWOc", 0.1084802),
  buy("ORCLc", 0.23310805),
  buy("MRVLc", 0.17778201),
];
const ledger = [{ kind: "deposit" as const, usdc: 100, at }, ...buys];
const held = buys.map(({ symbol, units, price }) => ({
  symbol,
  units,
  entryPrice: price,
  cost: 25,
  value: 25,
}));
const record = {
  funding: { mode: "live", amount: 100 },
  ledger,
  holdings: held,
  cash: 0,
  rules: [],
} as unknown as StrategyRecord;

const realMarket = [
  { symbol: "SNDKc", name: "Sandisk", price: 716.65 },
  { symbol: "TTWOc", name: "Take-Two", price: 233.59 },
  { symbol: "ORCLc", name: "Oracle", price: 110.12 },
  { symbol: "MRVLc", name: "Marvell", price: 143.83 },
];
const pools = { SNDKc: 85.33, TTWOc: 230.46, ORCLc: 107.26, MRVLc: 140.56 };

describe("what a wallet's strategy is worth", () => {
  it("is what its pools would give, not the real token's price: no profit that nobody made", () => {
    const standing = computeStanding(
      record,
      priceStocks(record, realMarket, pools)
    );
    expect(standing.value).toBeCloseTo(99.95, 0);
    expect(standing.change).toBeCloseTo(0, 2);
    expect(
      toValuedRecord(record, pools).holdings.reduce(
        (sum, { value }) => sum + value,
        0
      )
    ).toBeCloseTo(99.95, 0);
  });

  it("never borrows the real market's price when a pool can't be read: that stock stays at what was paid", () => {
    const { SNDKc: _unread, ...rest } = pools;
    const standing = computeStanding(
      record,
      priceStocks(record, realMarket, rest)
    );
    expect(
      standing.positions.find(({ symbol }) => symbol === "SNDKc")!.value
    ).toBeCloseTo(25, 6);
    expect(
      computeStanding(record, priceStocks(record, realMarket, {})).value
    ).toBeCloseTo(100, 6);
  });

  it("leaves a simulated strategy on the market's prices", () => {
    const simulated = {
      ...record,
      funding: { mode: "testnet" as const, amount: 100 },
    };
    expect(priceStocks(simulated, realMarket, pools)).toBe(realMarket);
    expect(toValuedRecord(simulated, pools)).toBe(simulated);
  });

  it("asks the pools only about what wallet strategies hold, and leaves out what has no pool", async () => {
    expect(listWalletSymbols([record, record])).toEqual([
      "SNDKc",
      "TTWOc",
      "ORCLc",
      "MRVLc",
    ]);
    const { chain } = fakeChain(["SNDKc"]);
    chain.pool = async () => ({
      usdcReserve: parseUnits("471455.148556", 6),
      stockReserve: parseUnits("5525.31527774", 8),
      feeBps: 5,
    });
    const read = await readPoolPrices(chain, ["SNDKc", "NOPEc"]);
    expect(Object.keys(read)).toEqual(["SNDKc"]);
    expect(read.SNDKc).toBeCloseTo(85.33, 2);
  });
});
