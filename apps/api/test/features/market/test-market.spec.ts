import type { Address } from "viem";

import { testMarket } from "@/features/market/test-market";

const TOKEN = "0x0000000000000000000000000000000000000001" as Address;

describe("what the test market has", () => {
  it("knows a stock by the name its test token has", async () => {
    const tokens = async () => new Map([["BRKBc", TOKEN]]);
    const has = await testMarket({ tokens })();

    expect(has("BRK.Bc")).toBe(true);
    expect(has("ROKc")).toBe(false);
  });

  it("has nothing when the chain can't be read", async () => {
    const tokens = async () => {
      throw new Error("down");
    };
    const has = await testMarket({ tokens })();

    expect(has("ROKc")).toBe(false);
  });
});
