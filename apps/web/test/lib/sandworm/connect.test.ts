import { afterEach, describe, expect, it, vi } from "vitest";

import { connectSandworm, needsConnect } from "@/lib/sandworm/connect";

afterEach(() => vi.unstubAllGlobals());

describe("when the person has to connect Sandworm again", () => {
  it("is a 401 that says so, and nothing else", () => {
    expect(
      needsConnect(401, "Sandworm has signed you out. Connect Sandworm again")
    ).toBe(true);
    expect(needsConnect(401, "Connect Sandworm again, then confirm")).toBe(
      true
    );
    expect(needsConnect(401, "Sign in first")).toBe(false);
    expect(needsConnect(500, "Connect Sandworm again")).toBe(false);
  });

  it("sends them through Sandworm and back to the page they were on", () => {
    const assign = vi.fn();
    vi.stubGlobal("window", {
      location: { pathname: "/strategies/abc", search: "?tab=rules", assign },
    });

    connectSandworm();

    expect(assign).toHaveBeenCalledWith(
      "/api/auth/sandworm/connect?returnTo=%2Fstrategies%2Fabc%3Ftab%3Drules"
    );
  });
});
