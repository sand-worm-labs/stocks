import { aiCoverage } from "@/features/strategies/brief/ai-coverage";
import type {
  DesignFocus,
  Market,
} from "@/features/strategies/design/pipeline.types";

const stock = (symbol: string, name: string, liquidity?: number) => ({
  symbol,
  name,
  liquidity,
  price: liquidity ? 100 : undefined,
});

const market: Market = {
  stocks: [
    stock("METAc", "Meta Platforms", 500_000),
    stock("NVDAc", "NVIDIA", 900_000),
    stock("SNAPc", "Snap"),
  ],
  categories: [],
};
const focus = (symbols: string[], include = ["social media"]): DesignFocus => ({
  by: "ai",
  include,
  avoid: [],
  symbols,
});

describe("the coverage of a strategy the AI designed", () => {
  it("says nothing when the stocks it chose can be bought", () => {
    expect(
      aiCoverage({ focus: focus(["METAc"]), symbols: ["METAc"], market })
    ).toMatchObject({ basis: "named" });
  });

  it("says Base has nothing for the idea only when the AI searched and found none", () => {
    const coverage = aiCoverage({
      focus: focus([]),
      symbols: ["NVDAc"],
      market,
    });
    expect(coverage).toMatchObject({
      basis: "fallback",
      headline: "Nothing on Base for social media yet",
    });
  });

  it("names a chosen stock that can no longer be bought", () => {
    const coverage = aiCoverage({
      focus: focus(["METAc", "SNAPc"]),
      symbols: ["METAc"],
      market,
    });
    expect(coverage).toMatchObject({
      basis: "partly",
      couldntMatch: ["SNAPc"],
    });
  });

  it("says the stocks couldn't be loaded, not that nothing matches, when Base can't be read", () => {
    const coverage = aiCoverage({
      focus: focus([]),
      symbols: [],
      market: { stocks: [], categories: [] },
    });
    expect(coverage).toMatchObject({
      basis: "unavailable",
      headline: "Couldn't load the stocks on Base just now",
    });
  });
});
