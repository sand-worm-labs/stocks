import { describe, expect, it } from "vitest";

import {
  CLAIM_WEI,
  type Faucet,
  RETRY_MS,
  msUntilReady,
  pickTurn,
  planTurns,
  takeTurn,
} from "../../../src/features/gas/daily-claims.js";

const MARKET = "0xA26976aC01cE61041c784a61d20423eF01f0d9B2";
const GAS = "0x12B26F9dbfB7D7Ce393FF89b933B158345183b21";
const DAY_MS = 24 * 60 * 60 * 1000;
const SHARES = [
  { wallet: MARKET, perDay: 700n * CLAIM_WEI },
  { wallet: GAS, perDay: 300n * CLAIM_WEI },
] as const;

const giving: Faucet = { claim: async () => "sent" };

describe("a day of claims", () => {
  it("claims each wallet its share", async () => {
    const turns = planTurns([...SHARES], 0);
    const claims = { [MARKET]: 0, [GAS]: 0 };
    let now = 0;
    while (now < DAY_MS - 1) {
      const turn = pickTurn(turns, now);
      if (!turn) {
        now += Math.max(1, msUntilReady(turns, now));
        continue;
      }
      await takeTurn(turn, giving, now);
      claims[turn.wallet as keyof typeof claims] += 1;
    }
    expect(claims).toEqual({ [MARKET]: 700, [GAS]: 300 });
  });
});

describe("takeTurn", () => {
  it("keeps a refused claim owed, and waits before asking again", async () => {
    const turn = planTurns([...SHARES], 0)[0]!;
    const refusing: Faucet = { claim: async () => "slow-down" };

    await expect(takeTurn(turn, refusing, 0)).rejects.toThrow("slow down");
    expect(turn.dueAt).toBe(0);
    expect(pickTurn([turn], RETRY_MS - 1)).toBeUndefined();
    expect(pickTurn([turn], RETRY_MS)).toBe(turn);
  });

  it("lets the other wallet claim while one is refused", async () => {
    const turns = planTurns([...SHARES], 0);
    const failing: Faucet = {
      claim: async () => {
        throw new Error("daily limit");
      },
    };

    await expect(takeTurn(turns[0]!, failing, 0)).rejects.toThrow(
      "daily limit"
    );
    expect(pickTurn(turns, 0)?.wallet).toBe(GAS);
  });
});
