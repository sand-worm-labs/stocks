import { describe, expect, it } from "vitest";

import {
  CLAIM_WEI,
  type Faucet,
  type TopUpPace,
  claimsNeeded,
  topUp,
} from "../../../src/features/gas/top-up.js";

const WALLET = "0xA26976aC01cE61041c784a61d20423eF01f0d9B2";
const MIN = 10n * CLAIM_WEI;
const PACE: TopUpPace = { pauseMs: 1, waitMs: 2, giveUpAfter: 3 };

const noSleep = async () => undefined;

function faucetAnswering(...answers: Array<"sent" | "slow-down">): {
  faucet: Faucet;
  asked: () => number;
} {
  let asked = 0;
  const faucet: Faucet = {
    claim: async () => answers[asked++] ?? "sent",
  };
  return { faucet, asked: () => asked };
}

describe("claimsNeeded", () => {
  it("is nothing for a wallet that holds enough", () => {
    expect(claimsNeeded(MIN, MIN)).toBe(0);
    expect(claimsNeeded(MIN + 1n, MIN)).toBe(0);
  });

  it("rounds up, so the wallet ends at or above the floor", () => {
    expect(claimsNeeded(MIN - CLAIM_WEI, MIN)).toBe(1);
    expect(claimsNeeded(MIN - CLAIM_WEI - 1n, MIN)).toBe(2);
    expect(claimsNeeded(0n, MIN)).toBe(10);
  });
});

describe("topUp", () => {
  it("leaves a wallet that has enough alone", async () => {
    const { faucet, asked } = faucetAnswering();
    const result = await topUp(
      { balanceOf: async () => MIN },
      faucet,
      WALLET,
      MIN,
      PACE,
      noSleep
    );
    expect(result).toEqual({ kind: "enough", balance: MIN });
    expect(asked()).toBe(0);
  });

  it("claims as many times as the wallet is missing", async () => {
    const { faucet, asked } = faucetAnswering();
    const result = await topUp(
      { balanceOf: async () => MIN - 3n * CLAIM_WEI },
      faucet,
      WALLET,
      MIN,
      PACE,
      noSleep
    );
    expect(result).toEqual({ kind: "topped-up", sent: 3, wanted: 3 });
    expect(asked()).toBe(3);
  });

  it("waits when told to slow down, and claims again", async () => {
    const waits: number[] = [];
    const { faucet } = faucetAnswering("slow-down", "sent", "sent");
    const result = await topUp(
      { balanceOf: async () => MIN - 2n * CLAIM_WEI },
      faucet,
      WALLET,
      MIN,
      PACE,
      async milliseconds => void waits.push(milliseconds)
    );
    expect(result).toEqual({ kind: "topped-up", sent: 2, wanted: 2 });
    expect(waits[0]).toBe(PACE.waitMs);
  });

  it("gives up on a wallet after too many slow-downs in a row", async () => {
    const { faucet, asked } = faucetAnswering(
      "slow-down",
      "slow-down",
      "slow-down",
      "sent"
    );
    const result = await topUp(
      { balanceOf: async () => 0n },
      faucet,
      WALLET,
      MIN,
      PACE,
      noSleep
    );
    expect(result).toEqual({ kind: "topped-up", sent: 0, wanted: 10 });
    expect(asked()).toBe(PACE.giveUpAfter);
  });

  it("lets a refusal other than slow-down reach the caller", async () => {
    const faucet: Faucet = {
      claim: async () => {
        throw new Error("daily limit");
      },
    };
    await expect(
      topUp({ balanceOf: async () => 0n }, faucet, WALLET, MIN, PACE, noSleep)
    ).rejects.toThrow("daily limit");
  });
});
