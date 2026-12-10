import { addPriceHistory } from "@/features/market/price-history";

const stocks = [{ symbol: "NVDAc" }, { symbol: "AAPLc" }, { symbol: "TSLAc" }];

describe("the prices over time a rule is checked against", () => {
  it("gives each stock asked for the closes of the share behind it", async () => {
    const asked: string[] = [];
    const readCloses = async (ticker: string) => {
      asked.push(ticker);
      return [1, 2, 3];
    };

    const listed = await addPriceHistory(
      stocks,
      ["nvdac", "AAPLc"],
      readCloses
    );

    expect(asked.sort()).toEqual(["AAPL", "NVDA"]);
    expect(listed).toEqual([
      { symbol: "NVDAc", series: [1, 2, 3] },
      { symbol: "AAPLc", series: [1, 2, 3] },
      { symbol: "TSLAc" },
    ]);
  });

  it("leaves a stock without when its closes can't be read, so its rule says so", async () => {
    const listed = await addPriceHistory(stocks, ["NVDAc"], async () => []);

    expect(listed[0]).toEqual({ symbol: "NVDAc" });
  });
});
