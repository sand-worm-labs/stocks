import { decodeFunctionData } from "viem";
import { describe, expect, it } from "vitest";

import { cashFaucetAbi } from "@/contracts/cash-abi";
import { buildCashClaimCall } from "@/utils/scaffold-eth/cash-claim-call";

const faucet = `0x${"f".repeat(40)}` as const;

describe("cashClaimCall", () => {
  it("claims with claim(), sent to the faucet", () => {
    const { to, data } = buildCashClaimCall(faucet);
    expect(to).toBe(faucet);
    expect(decodeFunctionData({ abi: cashFaucetAbi, data })).toMatchObject({
      functionName: "claim",
    });
  });
});
