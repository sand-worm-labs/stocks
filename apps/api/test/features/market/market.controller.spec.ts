import { BadRequestException } from "@nestjs/common";

import { MarketController } from "@/features/market/market.controller";

const yahoo = {
  fetchQuotes: jest.fn(),
  getHistory: jest.fn(),
  findChartSymbol: jest.fn(),
  getDailyPrices: jest.fn(),
};
const coingecko = {
  fetchTokens: jest.fn(),
  fetchTokenHistory: jest.fn(),
  fetchEthPrice: jest.fn(),
};
const dexscreener = { fetchPoolQuotes: jest.fn() };

const controller = () =>
  new MarketController(
    yahoo as never,
    coingecko as never,
    dexscreener as never,
    {} as never
  );

describe("the market endpoints", () => {
  beforeEach(() => jest.resetAllMocks());

  it("reads a comma list, trimmed, with the empty ones dropped", () => {
    controller().listQuotes(" AAPL, NVDA ,,");
    expect(yahoo.fetchQuotes).toHaveBeenCalledWith(["AAPL", "NVDA"]);
  });

  it("refuses a window that is not day, week or month", () => {
    expect(() => controller().fundHistory("SPY", "year")).toThrow(
      BadRequestException
    );
    expect(() => controller().getTokenHistory("x", "hour")).toThrow(
      BadRequestException
    );
  });

  it("passes a good window on, and asks for a day when none is given", () => {
    controller().fundHistory("SPY", "week");
    controller().fundHistory("SPY");
    expect(yahoo.getHistory).toHaveBeenNthCalledWith(1, "SPY", "week");
    expect(yahoo.getHistory).toHaveBeenNthCalledWith(2, "SPY", "day");
  });

  it("limits how many tickers and tokens one call may ask about", () => {
    expect(() =>
      controller().listQuotes(
        Array.from({ length: 61 }, (_, i) => `T${i}`).join(",")
      )
    ).toThrow(BadRequestException);
    expect(() =>
      controller().listPools(
        Array.from({ length: 201 }, (_, i) => `0x${i}`).join(",")
      )
    ).toThrow(BadRequestException);
  });

  it("checks the tickers and years of daily prices", () => {
    expect(() => controller().listDailyPrices(undefined)).toThrow(
      BadRequestException
    );
    expect(() => controller().listDailyPrices("AAPL", "0")).toThrow(
      BadRequestException
    );
    expect(() => controller().listDailyPrices("AAPL", "11")).toThrow(
      BadRequestException
    );
    expect(() => controller().listDailyPrices("AAPL", "x")).toThrow(
      BadRequestException
    );

    controller().listDailyPrices("AAPL,NVDA");
    expect(yahoo.getDailyPrices).toHaveBeenCalledWith(["AAPL", "NVDA"], 3);
  });

  it("wraps a symbol and a price in an object, so a missing one is plain", async () => {
    yahoo.findChartSymbol.mockResolvedValue("NASDAQ:META");
    coingecko.fetchEthPrice.mockResolvedValue(undefined);
    expect(await controller().getChartSymbol("META")).toEqual({
      symbol: "NASDAQ:META",
    });
    expect(await controller().getEthPrice()).toEqual({ usd: undefined });
  });
});
