import { decodeFunctionData } from "viem";
import { describe, expect, it } from "vitest";

import { cashFaucetAbi } from "@/lib/faucet/cash-abi";
import { cashClaimCall } from "@/lib/faucet/cash-claim-call";

const faucet = `0x${"f".repeat(40)}` as const;

describe("cashClaimCall", () => {
  it("claims with claim(), sent to the faucet", () => {
    const { to, data } = cashClaimCall(faucet);
    expect(to).toBe(faucet);
    expect(decodeFunctionData({ abi: cashFaucetAbi, data })).toMatchObject({
      functionName: "claim",
    });
  });
});
