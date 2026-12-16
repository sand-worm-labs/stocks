import { readBacktestPeriod } from "@/features/strategies/brief/backtest-period";

describe("the period an idea asks to be tested on", () => {
  it("reads the words for looking back", () => {
    expect(readBacktestPeriod("tsla 20/50 ma crossover, last 90 days")).toBe(
      90
    );
    expect(readBacktestPeriod("nvda buy and hold over the last 6 months")).toBe(
      183
    );
    expect(readBacktestPeriod("past two years of Apple")).toBe(730);
    expect(readBacktestPeriod("Backtest it over 5 years")).toBe(1825);
    expect(readBacktestPeriod("test it on the last year")).toBe(365);
  });

  it("keeps it to what a test can do", () => {
    expect(readBacktestPeriod("buy nvda, last 30 days")).toBe(90);
    expect(readBacktestPeriod("past 40 years")).toBe(3650);
  });

  it("doesn't take how long they mean to hold for it", () => {
    expect(
      readBacktestPeriod("Grow 500 USDC with robotics over 3+ years")
    ).toBeUndefined();
    expect(
      readBacktestPeriod("stocks that did well last year")
    ).toBeUndefined();
    expect(
      readBacktestPeriod("Buy and hold Tesla with 200 USDC")
    ).toBeUndefined();
  });
});
