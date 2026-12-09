import { describe, expect, it, vi } from "vitest";

import { topUpGas } from "@/lib/wallet/gas";

// A plain function, as a spy keeps each rejection it hands out, which a test would then be told of as one nobody handled
let ask: (path: string, method: string, body: unknown) => Promise<unknown>;
vi.mock("@/lib/strategies/client", () => ({
  call: (path: string, method: string, body: unknown) =>
    ask(path, method, body),
}));

describe("topUpGas", () => {
  it("asks the API to give the wallet its gas", async () => {
    const asked: unknown[][] = [];
    ask = async (...args) => {
      asked.push(args);
      return { status: "sent" };
    };

    await topUpGas("0xabc", "jwt");

    expect(asked).toEqual([
      ["/api/wallet/gas", "POST", { address: "0xabc", token: "jwt" }],
    ]);
  });

  it("never stops the send when it can't be given, as the wallet may have gas of its own", async () => {
    ask = () => Promise.reject(new Error("down"));
    await expect(topUpGas("0xabc")).resolves.toBeUndefined();
  });
});
