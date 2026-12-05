import { describe, expect, it } from "vitest";

import {
  isNewHigh,
  answersFor,
  isBuyClosed,
  isSignalDue,
  spendable,
} from "../../../src/features/invest/vault-work.js";

const HOUR = 3600n;

describe("a keeper's work on a vault", () => {
  it("sends only the codes the vault has a rule for", () => {
    const signal = { canBuy: true, isSellDue: false, isFallDue: true };
    const asked = { buyNeedsSignal: false, sellsOnSignal: true };
    expect(answersFor(signal, { ...asked, fallSellBps: 5000 })).toEqual([
      { code: 2, isYes: false },
      { code: 3, isYes: true },
    ]);
    expect(
      answersFor(signal, { ...asked, sellsOnSignal: false, fallSellBps: 0 })
    ).toEqual([]);
  });

  it("sends a yes when it is new or running out", () => {
    const now = 100n * HOUR;
    expect(isSignalDue({ asOf: 0n, isYes: false }, true, now)).toBe(true);
    expect(isSignalDue({ asOf: now - HOUR, isYes: true }, true, now)).toBe(
      false
    );
    expect(
      isSignalDue({ asOf: now - 13n * HOUR, isYes: true }, true, now)
    ).toBe(true);
  });

  it("sends a no only to take back a yes, even one that ran out", () => {
    const now = 100n * HOUR;
    expect(isSignalDue({ asOf: 0n, isYes: false }, false, now)).toBe(false);
    expect(
      isSignalDue({ asOf: now - 48n * HOUR, isYes: true }, false, now)
    ).toBe(true);
  });

  it("buys nothing the app now says no to, whatever the vault still holds", () => {
    const no = { canBuy: false, isSellDue: false, isFallDue: false };
    expect(isBuyClosed([{ ...no, token: "0xAB" }], "0xab")).toBe(true);
    expect(isBuyClosed([{ ...no, token: "0xAB" }], "0xcd")).toBe(false);
    expect(isBuyClosed([], "0xab")).toBe(false);
  });

  it("records a high only once it is worth recording", () => {
    expect(isNewHigh(1_000n, 1_005n)).toBe(false);
    expect(isNewHigh(1_000n, 1_006n)).toBe(true);
  });

  it("spends no more than is owed, held, OK'd and left under the cap", () => {
    expect(spendable({ owed: 50n, cash: 80n })).toBe(50n);
    expect(spendable({ owed: 50n, cash: 40n, approved: 30n })).toBe(30n);
    expect(spendable({ owed: 50n, cash: 40n, room: 0n })).toBe(0n);
  });
});
