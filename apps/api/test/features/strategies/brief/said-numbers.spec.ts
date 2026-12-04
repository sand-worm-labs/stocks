import { isSaidIn } from "@/features/strategies/brief/said-numbers";

describe("whether the idea gave a rule its number", () => {
  const said = "put 100k in, half in any one stock, i'd panic at -20%";

  it("takes a number however it was written", () => {
    expect(isSaidIn({ type: "budget", amount: 100_000 }, said)).toBe(true);
    expect(isSaidIn({ type: "max-weight", limit: 0.5 }, said)).toBe(true);
    expect(isSaidIn({ type: "portfolio-stop", limit: 0.2 }, said)).toBe(true);
    const spelled = "five hundred dollars";
    expect(isSaidIn({ type: "budget", amount: 500 }, spelled)).toBe(true);
  });

  it("refuses one nobody said", () => {
    expect(isSaidIn({ type: "min-liquidity", amount: 40_000 }, said)).toBe(
      false
    );
  });

  it("has nothing to ask of a rule with no number", () => {
    expect(isSaidIn({ type: "approval" }, "ask before buying")).toBe(true);
  });
});
