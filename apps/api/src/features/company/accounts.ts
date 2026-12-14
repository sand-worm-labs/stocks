import type { Split } from "@/infrastructure/datasource/datasource.types";
import type {
  SecFact,
  SecFacts,
} from "@/infrastructure/datasource/sec/sec.service";

import type { CompanySnapshot } from "./company.types";

// A company's filed accounts, turned into what it had reported on each day something new was filed. A later filing never changes an earlier
// day's answer, so a test reads only what could have been known then.

// Companies change which label they file a figure under, so each is looked for under all of its labels, the first of them preferred
const GROSS_PROFIT = ["GrossProfit"];
const REVENUE = [
  "Revenues",
  "RevenueFromContractWithCustomerExcludingAssessedTax",
];
const COST = ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"];
const NET_INCOME = ["NetIncomeLoss"];
const ASSETS = ["Assets"];
const SHARES = ["WeightedAverageNumberOfDilutedSharesOutstanding"];
const PER_SHARE = ["EarningsPerShareDiluted"];
// What the owners' share comes to: the rest of what the company has is owed to someone
const EQUITY = [
  "StockholdersEquity",
  "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
];

// Quarterly and yearly reports of companies that report in US dollars. A company that files another way has no accounts here.
const REPORTS = new Set(["10-K", "10-K/A", "10-Q", "10-Q/A"]);

type Period = { from: number; to: number; fact: SecFact };

const DAY_MS = 24 * 60 * 60_000;
const daysAt = (date: string) => Math.round(Date.parse(date) / DAY_MS);
const lengthOf = ({ from, to }: Period) => to - from;
const isAYear = (period: Period) =>
  lengthOf(period) >= 350 && lengthOf(period) <= 380;

// Every fact under these labels, oldest filing first and the preferred label last, so that reading them in order leaves the right one
function readFacts(facts: SecFacts, labels: string[], unit: string) {
  const found = labels.toReversed().flatMap(label => {
    const units = facts[label]?.units[unit] ?? [];
    return units.filter(({ form }) => REPORTS.has(form));
  });
  return found.toSorted((first, second) =>
    first.filed.localeCompare(second.filed)
  );
}

// The figures for each period as they stood on a day: a restatement filed by then replaces what was said before
function asOf(facts: SecFact[], day: string) {
  const periods = new Map<string, Period>();
  for (const fact of facts) {
    if (fact.filed > day) continue;
    const from = daysAt(fact.start ?? fact.end);
    periods.set(`${fact.start}|${fact.end}`, {
      from,
      to: daysAt(fact.end),
      fact,
    });
  }
  return [...periods.values()];
}

const latestOf = (periods: Period[]) =>
  periods.length ? Math.max(...periods.map(({ to }) => to)) : undefined;

/// What a figure came to over the latest 12 months: the last year's, plus this year so far, less the same stretch a year before
function lastTwelveMonths(periods: Period[]) {
  const latest = latestOf(periods);
  if (latest === undefined) return undefined;
  const ending = periods.filter(({ to }) => to === latest);
  const whole = ending.find(isAYear);
  if (whole) return { value: whole.fact.val, end: whole.fact.end };

  const years = periods.filter(one => isAYear(one) && one.to < latest);
  const lastYear = years.toSorted((first, second) => second.to - first.to)[0];
  if (!lastYear || latest - lastYear.to > 380) return undefined;
  // This year so far starts where the last one ended
  const soFar = ending.find(one => Math.abs(one.from - lastYear.to) <= 10);
  if (!soFar) return undefined;
  const before = periods.find(
    one =>
      Math.abs(lengthOf(one) - lengthOf(soFar)) <= 10 &&
      Math.abs(one.to - (latest - 365)) <= 15
  );
  if (!before) return undefined;
  const value = lastYear.fact.val + soFar.fact.val - before.fact.val;
  return { value, end: soFar.fact.end };
}

type Sum = ReturnType<typeof lastTwelveMonths>;

// How much larger the latest 12 months were than the 12 months a year before. Nothing to compare with a loss or no sales.
function growth(periods: Period[]) {
  const latest = latestOf(periods);
  if (latest === undefined) return undefined;
  const earlier = periods.filter(({ to }) => to <= latest - 350);
  const now = lastTwelveMonths(periods);
  const before = lastTwelveMonths(earlier);
  if (!now || !before || before.value <= 0) return undefined;
  // A gap in the filings would compare against a year long gone
  if (Math.abs(daysAt(now.end) - daysAt(before.end) - 365) > 15)
    return undefined;
  return now.value / before.value - 1;
}

const newestOf = (periods: Period[]) =>
  periods.toSorted((first, second) => second.to - first.to)[0];

// The part of what a company has that it owes
function shareOwed(assets: Period, equity: Period | undefined) {
  if (!equity || equity.to !== assets.to || assets.fact.val <= 0)
    return undefined;
  return 1 - equity.fact.val / assets.fact.val;
}

// Sales less what they cost, for a company that doesn't file the gross profit itself
function salesLessCost(revenue: Sum, cost: Sum) {
  if (!revenue || !cost || revenue.end !== cost.end) return undefined;
  return { value: revenue.value - cost.value, end: revenue.end };
}

// The newer of the two: a label a company stopped using years ago still has its old figures
const newer = (first: Sum, second: Sum) => {
  if (!first || !second) return first ?? second;
  return second.end > first.end ? second : first;
};

// The figure for the latest period, taken over the shortest stretch it was given for
function latestShortest(periods: Period[]) {
  const latest = latestOf(periods);
  if (latest === undefined) return undefined;
  return periods
    .filter(({ to }) => to === latest)
    .toSorted((first, second) => lengthOf(first) - lengthOf(second))[0];
}

type Count = { count: number; to: number; filed: string } | undefined;

function filedCount(shares: Period[]): Count {
  const found = latestShortest(shares);
  if (!found) return undefined;
  const { val, filed } = found.fact;
  return { count: val, to: found.to, filed };
}

// Some companies with more than one kind of share file no total count, but their earnings and earnings per share give it
function impliedCount(income: Period[], perShare: Period[]): Count {
  const each = latestShortest(perShare);
  if (!each || !each.fact.val) return undefined;
  const whole = income.find(
    one => one.from === each.from && one.to === each.to
  );
  if (!whole) return undefined;
  const count = whole.fact.val / each.fact.val;
  return count > 0 ? { count, to: each.to, filed: each.fact.filed } : undefined;
}

// The newest count there is, brought up to today's shares
function latestShares(filed: Count, implied: Count, splits: Split[]) {
  const found = implied && (!filed || implied.to > filed.to) ? implied : filed;
  if (!found) return undefined;
  // A count filed after a split already says the new number
  return splits
    .filter(split => split.date > found.filed)
    .reduce((count, split) => count * split.ratio, found.count);
}

type Filed = Record<
  | "gross"
  | "revenue"
  | "cost"
  | "income"
  | "assets"
  | "equity"
  | "shares"
  | "perShare",
  SecFact[]
>;

function snapshotOn(
  day: string,
  filed: Filed,
  splits: Split[]
): CompanySnapshot | undefined {
  const gross = lastTwelveMonths(asOf(filed.gross, day));
  const computed = salesLessCost(
    lastTwelveMonths(asOf(filed.revenue, day)),
    lastTwelveMonths(asOf(filed.cost, day))
  );
  const profit = newer(gross, computed);
  const income = lastTwelveMonths(asOf(filed.income, day));
  const assets = newestOf(asOf(filed.assets, day));
  if (!assets) return undefined;

  const end = income?.end ?? assets.fact.end;
  // A profit left over from a label no longer used says nothing about the company now
  const isCurrent = profit && assets.to - daysAt(profit.end) <= 100;
  return {
    filed: day,
    end,
    quality:
      isCurrent && assets.fact.val > 0
        ? profit.value / assets.fact.val
        : undefined,
    earnings: income?.value,
    salesGrowth: growth(asOf(filed.revenue, day)),
    earningsGrowth: growth(asOf(filed.income, day)),
    owed: shareOwed(assets, newestOf(asOf(filed.equity, day))),
    shares: latestShares(
      filedCount(asOf(filed.shares, day)),
      impliedCount(asOf(filed.income, day), asOf(filed.perShare, day)),
      splits
    ),
  };
}

export function toSnapshots(facts: SecFacts, splits: Split[] = []) {
  const filed: Filed = {
    gross: readFacts(facts, GROSS_PROFIT, "USD"),
    revenue: readFacts(facts, REVENUE, "USD"),
    cost: readFacts(facts, COST, "USD"),
    income: readFacts(facts, NET_INCOME, "USD"),
    assets: readFacts(facts, ASSETS, "USD"),
    equity: readFacts(facts, EQUITY, "USD"),
    shares: readFacts(facts, SHARES, "shares"),
    perShare: readFacts(facts, PER_SHARE, "USD/shares"),
  };
  const days = [...new Set(filed.assets.map(fact => fact.filed))];
  return days.flatMap(day => snapshotOn(day, filed, splits) ?? []);
}
