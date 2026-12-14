import { PiWarningCircle } from "react-icons/pi";

import { cn } from "@/lib/utils";
import type { StockMeasure, StockWarning } from "@/types/playbook";

const TONE = { serious: "text-red-600", notice: "text-amber-600" };

// The news services' terms ask to be named beside what comes from them
const credit = ({ source, via }: StockWarning) =>
  source === "News" && via ? `News via ${via}` : source;

// What was and wasn't looked at, so an empty list is never taken for good news
function describeChecked(stocks: StockMeasure[]) {
  const unread = [
    !stocks.every(stock => stock.isFilingsChecked) && "company filings",
    !stocks.every(stock => stock.isNewsChecked) && "the news",
    // Missing while they are still being read, and for a company that doesn't file them
    !stocks.every(stock => stock.insiders) && "director dealings",
  ].filter(Boolean);
  if (unread.length)
    return `Not checked for every stock: ${unread.join(", ")}.`;
  if (stocks.some(stock => stock.warnings.length)) return undefined;
  return "Nothing flagged in company filings or last week's headlines.";
}

// Serious events and worrying headlines about the companies, each with where to read it. A thing to look into, not a forecast of the price.
export function WarningList({ stocks }: { stocks: StockMeasure[] }) {
  const found = stocks.flatMap(({ symbol, warnings }) =>
    warnings.map(warning => ({ symbol, ...warning }))
  );
  const checked = describeChecked(stocks);

  return (
    <div className="flex flex-col gap-1.5">
      {found.length > 0 && (
        <ul aria-label="Warnings" className="flex flex-col gap-1.5">
          {found.map(({ symbol, ...warning }) => {
            const { level, text, date, url } = warning;
            return (
              <li
                key={`${symbol}-${url}-${text}`}
                className="flex gap-2 text-xs leading-5"
              >
                <PiWarningCircle
                  size={16}
                  aria-hidden="true"
                  className={cn("mt-0.5 flex-none", TONE[level])}
                />
                <span className="min-w-0">
                  <span className="font-medium">{symbol}</span> {text}{" "}
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ink-400 hover:text-ink-100 whitespace-nowrap underline"
                  >
                    {credit(warning)}, {date}
                  </a>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {checked && <p className="text-ink-400 text-xs">{checked}</p>}
    </div>
  );
}
