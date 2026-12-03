import { PiWarning } from "react-icons/pi";

import { Card } from "@/components/ui/card";
import type { Portfolio } from "@/types/portfolios";

// Said above any figures that can't be fully trusted: a number is never shown as sound when its price is missing or off the real market
export function PriceWarnings({ portfolios }: { portfolios: Portfolio[] }) {
  // A stock held by several strategies is said once
  const messages = [
    ...new Set(
      portfolios.flatMap(({ priceChecks = [] }) =>
        priceChecks.map(({ message }) => message)
      )
    ),
  ];
  if (!messages.length) return null;

  return (
    <Card
      role="alert"
      className="flex items-start gap-3 border-amber-500/60 p-4 dark:border-amber-400/50"
    >
      <PiWarning
        size={20}
        aria-hidden="true"
        className="mt-0.5 flex-none text-amber-700 dark:text-amber-400"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-sm font-medium">
          Check these prices before you rely on the figures
        </h2>
        <ul className="text-ink-200 flex flex-col gap-1 text-[13px] leading-5">
          {messages.map(message => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
