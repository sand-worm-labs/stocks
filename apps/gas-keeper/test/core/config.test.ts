import { parseEther } from "viem";
import { describe, expect, it } from "vitest";

import { readConfig } from "../../src/core/config.js";

const WALLET = "0xA26976aC01cE61041c784a61d20423eF01f0d9B2";
const OTHER = "0xa0e62490EE0b2AaD0D2f0C1CF2254bDdEa11846f";
const set = {
  CDP_API_KEY_ID: "id",
  CDP_API_KEY_SECRET: "secret",
  WATCHED_ADDRESSES: WALLET,
};

describe("readConfig", () => {
  it("keeps 0.01 ETH in a wallet unless told otherwise", () => {
    expect(readConfig(set).minBalance).toBe(parseEther("0.01"));
  });

  it("takes a list of wallets and a floor", () => {
    const config = readConfig({
      ...set,
      WATCHED_ADDRESSES: `${WALLET}, ${OTHER}`,
      MIN_ETH: "0.1",
    });
    expect(config.wallets).toEqual([WALLET, OTHER]);
    expect(config.minBalance).toBe(parseEther("0.1"));
  });

  it("says what is missing", () => {
    expect(() => readConfig({})).toThrow(/CDP_API_KEY_ID/);
    expect(() => readConfig({ ...set, WATCHED_ADDRESSES: "nope" })).toThrow(
      /0x address/
    );
  });
});
