import { parseEther } from "viem";
import { describe, expect, it } from "vitest";

import { readConfig } from "../../src/core/config.js";

const WALLET = "0xA26976aC01cE61041c784a61d20423eF01f0d9B2";
const set = { CDP_API_KEY_ID: "id", CDP_API_KEY_SECRET: "secret" };

describe("readConfig", () => {
  it("splits 0.1 ETH a day 70 to 30 unless told otherwise", () => {
    const amounts = readConfig(set).shares.map(({ perDay }) => perDay);
    expect(amounts).toEqual([parseEther("0.07"), parseEther("0.03")]);
  });

  it("takes other shares", () => {
    const config = readConfig({ ...set, DAILY_SHARES: `${WALLET}:0.1` });
    expect(config.shares).toEqual([
      { wallet: WALLET, perDay: parseEther("0.1") },
    ]);
  });

  it("says what is wrong", () => {
    expect(() => readConfig({})).toThrow(/CDP_API_KEY_ID/);
    expect(() => readConfig({ ...set, DAILY_SHARES: "nope" })).toThrow(
      /0x address/
    );
    expect(() => readConfig({ ...set, DAILY_SHARES: `${WALLET}:0` })).toThrow(
      /at least one claim/
    );
  });
});
