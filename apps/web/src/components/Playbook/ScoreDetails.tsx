import type { InsiderDealings, StockMeasure } from "@/types/playbook";

type Figure = {
  key:
    | "momentum"
    | "trend"
    | "volatility"
    | "worstFall"
    | "quality"
    | "salesGrowth"
    | "earningsGrowth"
    | "owed"
    | "earningsYield";
  label: string;
  // Whether it can go either way, so a gain is marked as one
  isSigned?: boolean;
};

const FIGURES: Figure[] = [
  {
    key: "momentum",
    label: "12 months, leaving out the latest",
    isSigned: true,
  },
  { key: "trend", label: "Against its 200-day average", isSigned: true },
  { key: "volatility", label: "Typical swing in a year" },
  { key: "worstFall", label: "Worst fall in the last year", isSigned: true },
  { key: "quality", label: "A year's gross profit for its assets" },
  { key: "salesGrowth", label: "Sales against a year before", isSigned: true },
  {
    key: "earningsGrowth",
    label: "Earnings against a year before",
    isSigned: true,
  },
  { key: "owed", label: "What it owes of what it has" },
  { key: "earningsYield", label: "A year's earnings for its price" },
];

function formatFigure(value: number, isSigned?: boolean) {
  const percent = `${Math.round(Math.abs(value) * 100)}%`;
  if (value < 0) return `−${percent}`;
  return isSigned ? `+${percent}` : percent;
}

// A fall of more than all of last year's earnings is a loss, which a percentage says badly
const formatRead = (stock: StockMeasure, { key, isSigned }: Figure) => {
  const value = stock[key]!;
  if (key === "earningsGrowth" && value < -1) return "Now a loss";
  return formatFigure(value, isSigned);
};

const formatDollars = (amount: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(amount);

const people = (count: number) =>
  count === 1 ? "1 director or officer" : `${count} directors and officers`;

function describeDealings({ buyers, bought, sellers, sold }: InsiderDealings) {
  if (!buyers && !sellers)
    return "No director or officer bought or sold on the market in 90 days.";
  const said = [
    buyers && `${people(buyers)} bought ${formatDollars(bought)}`,
    sellers && `${people(sellers)} sold ${formatDollars(sold)}`,
  ].filter(Boolean);
  return `In 90 days, ${said.join(" and ")}.`;
}

/// Whether there is anything to open: a company with no listed shares or filings has only its warnings, listed below the marks
export const hasDetails = (stock: StockMeasure) =>
  FIGURES.some(({ key }) => stock[key] !== undefined) ||
  stock.insiders !== undefined ||
  stock.goodNews.length > 0;

const LINK = "text-ink-400 hover:text-ink-100 whitespace-nowrap underline";

// The figures behind one stock's marks, who has been dealing in it and what may be good news, each with where to read it
export function ScoreDetails({ stock }: { stock: StockMeasure }) {
  const { insiders, goodNews } = stock;
  const read = FIGURES.filter(({ key }) => stock[key] !== undefined);

  return (
    <div className="flex flex-col gap-2 pt-2 text-xs leading-5">
      <dl className="flex flex-col">
        {read.map(figure => (
          <div key={figure.key} className="flex justify-between gap-3">
            <dt className="text-ink-300">{figure.label}</dt>
            <dd className="tabular-nums">{formatRead(stock, figure)}</dd>
          </div>
        ))}
      </dl>
      {insiders && (
        <p>
          {describeDealings(insiders)}{" "}
          {insiders.latestBuy && (
            <a
              href={insiders.latestBuy.url}
              target="_blank"
              rel="noopener noreferrer"
              className={LINK}
            >
              Latest purchase, {insiders.latestBuy.date}
            </a>
          )}
        </p>
      )}
      {goodNews.length > 0 && (
        <ul aria-label="Good news" className="flex flex-col gap-1">
          {goodNews.map(({ text, date, url, via }) => (
            <li key={url}>
              {text}{" "}
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                News via {via}, {date}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
