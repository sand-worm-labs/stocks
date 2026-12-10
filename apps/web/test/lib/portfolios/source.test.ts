import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/strategies/source", () => ({
  getOwnStrategies: async () => [],
}));
vi.mock("react", async importOriginal => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

import { getPortfolios } from "@/lib/portfolios/source";

describe("getPortfolios", () => {
  it("has nothing for a person who has made no strategy", async () => {
    expect(await getPortfolios()).toEqual([]);
  });
});
