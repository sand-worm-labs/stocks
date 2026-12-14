import { toSnapshots } from "@/features/company/accounts";
import { accountsOn, earningsYield } from "@/features/playbook/measures";
import type { SecFacts } from "@/infrastructure/datasource/sec/sec.service";

const year = { start: "2023-01-01", end: "2023-12-31" };
const firstQuarter = { start: "2023-01-01", end: "2023-03-31" };
const thisQuarter = { start: "2024-01-01", end: "2024-03-31" };

const fact = (
  period: { start?: string; end: string },
  val: number,
  filed: string,
  form = "10-Q"
) => ({ ...period, val, filed, form });

// The year as filed in February, and the next year's first quarter as filed in May beside the quarter a year before it
const flow = (whole: number, before: number, now: number) => [
  fact(firstQuarter, before, "2023-05-01"),
  fact(year, whole, "2024-02-01", "10-K"),
  fact(firstQuarter, before, "2024-05-01"),
  fact(thisQuarter, now, "2024-05-01"),
];
const usd = (facts: ReturnType<typeof fact>[]) => ({ units: { USD: facts } });

const assets = [
  fact({ end: "2023-12-31" }, 2000, "2024-02-01", "10-K"),
  fact({ end: "2024-03-31" }, 2200, "2024-05-01"),
];
const shares = [
  fact(year, 100, "2024-02-01", "10-K"),
  fact(thisQuarter, 1010, "2024-05-01"),
];

const facts: SecFacts = {
  NetIncomeLoss: usd(flow(400, 80, 120)),
  GrossProfit: usd(flow(800, 170, 230)),
  Assets: usd(assets),
  WeightedAverageNumberOfDilutedSharesOutstanding: {
    units: { shares },
  },
};

const onFiling = (found: ReturnType<typeof toSnapshots>, filed: string) =>
  found.find(one => one.filed === filed)!;

describe("a company's filed accounts", () => {
  it("adds this year so far to last year's, less the same stretch before", () => {
    const found = toSnapshots(facts);

    expect(onFiling(found, "2024-02-01")).toMatchObject({
      end: "2023-12-31",
      earnings: 400,
      quality: 0.4,
      shares: 100,
    });
    expect(onFiling(found, "2024-05-01").earnings).toBe(440);
    expect(onFiling(found, "2024-05-01").quality).toBeCloseTo(860 / 2200);
  });

  it("keeps what was known on a day, whatever is restated later", () => {
    const restated: SecFacts = {
      ...facts,
      NetIncomeLoss: usd([
        ...flow(400, 80, 120),
        fact(year, 300, "2024-06-01", "10-K/A"),
      ]),
    };
    const found = toSnapshots(restated);

    expect(onFiling(found, "2024-02-01").earnings).toBe(400);
  });

  it("brings a share count filed before a split up to today's shares", () => {
    const found = toSnapshots(facts, [{ date: "2024-03-15", ratio: 10 }]);

    expect(onFiling(found, "2024-02-01").shares).toBe(1000);
    // Filed after the split, so it already says the new number
    expect(onFiling(found, "2024-05-01").shares).toBe(1010);
  });

  it("takes sales less their cost when the gross profit filed is years old", () => {
    const old = { start: "2009-01-01", end: "2009-12-31" };
    const found = toSnapshots({
      ...facts,
      GrossProfit: usd([fact(old, 5, "2010-02-01", "10-K")]),
      Revenues: usd(flow(1000, 200, 300)),
      CostOfRevenue: usd(flow(400, 80, 100)),
    });

    expect(onFiling(found, "2024-02-01").quality).toBeCloseTo(600 / 2000);
    expect(onFiling(found, "2024-05-01").quality).toBeCloseTo(680 / 2200);
  });

  it("works the share count out from earnings per share when none is filed", () => {
    const found = toSnapshots({
      NetIncomeLoss: facts.NetIncomeLoss!,
      Assets: facts.Assets!,
      EarningsPerShareDiluted: {
        units: { "USD/shares": [fact(year, 4, "2024-02-01", "10-K")] },
      },
    });

    expect(onFiling(found, "2024-02-01").shares).toBe(100);
  });

  it("reads nothing from a company that files another way", () => {
    expect(toSnapshots({})).toEqual([]);
  });
});

describe("what was on file on a day", () => {
  const found = toSnapshots(facts);

  it("is what was filed before it, and not the same day", () => {
    expect(accountsOn(found, "2024-05-01")!.filed).toBe("2024-02-01");
    expect(accountsOn(found, "2024-05-02")!.filed).toBe("2024-05-01");
    expect(accountsOn(found, "2024-01-01")).toBeUndefined();
  });

  it("is nothing once it is too old to say much", () => {
    expect(accountsOn(found, "2025-03-01")).toBeUndefined();
  });

  it("gives the earnings against the price, unless the figures can't be of one kind", () => {
    const accounts = accountsOn(found, "2024-03-01");
    expect(earningsYield(accounts, 80)).toBeCloseTo(400 / (100 * 80));
    expect(earningsYield(accounts, 0.001)).toBeUndefined();
    expect(earningsYield(undefined, 80)).toBeUndefined();
  });
});
