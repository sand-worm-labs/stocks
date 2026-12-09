"use client";

import { useMemo, useRef, useState } from "react";

import { Money } from "@/components/Money/Money";
import { Pagination } from "@/components/ui/pagination";
import { EXPOSURES_PER_PAGE } from "@/constants/token";
import { formatCount } from "@/lib/format";
import type { listExposure } from "@/lib/portfolios/portfolio";

import { ExposureItem } from "./ExposureItem";

export function ExposureCard({
  exposures,
}: {
  exposures: ReturnType<typeof listExposure>;
}) {
  const [requested, setPage] = useState(0);
  const top = useRef<HTMLElement>(null);
  // Where the most is held comes first, so the ones that matter are on the first page however many there are
  const ranked = useMemo(
    () => [...exposures].sort((first, second) => second.value - first.value),
    [exposures]
  );
  const total = ranked.reduce((sum, { value }) => sum + value, 0);
  // The list can shorten under the page, as live values change what is held
  const page = Math.min(
    requested,
    Math.max(Math.ceil(ranked.length / EXPOSURES_PER_PAGE) - 1, 0)
  );
  const go = (next: number) => {
    setPage(next);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      ref={top}
      className="flex scroll-mt-[calc(var(--shell-top)+1rem)] flex-col gap-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-lg font-medium">In your strategies</h2>
        {!!ranked.length && (
          <span className="text-ink-400 flex items-center gap-1.5 text-sm">
            {formatCount(ranked.length, "strategy")} ·{" "}
            <Money value={total} unit /> held
          </span>
        )}
      </div>
      {ranked.length ? (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {ranked
            .slice(page * EXPOSURES_PER_PAGE, (page + 1) * EXPOSURES_PER_PAGE)
            .map(exposure => (
              <li key={exposure.portfolio.id}>
                <ExposureItem {...exposure} />
              </li>
            ))}
        </ul>
      ) : (
        <p className="text-ink-400 text-sm">
          You don&apos;t hold this stock yet.
        </p>
      )}
      <Pagination
        page={page}
        pageSize={EXPOSURES_PER_PAGE}
        total={ranked.length}
        onPage={go}
      />
    </section>
  );
}
