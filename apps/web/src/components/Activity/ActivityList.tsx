import { Card } from "@/components/ui/card";
import { EmptyResults } from "@/components/ui/empty-results";
import { ACTIVITY_EMPTY, type ActivityFilter } from "@/constants/activity";
import { groupByDay, summarizeDay } from "@/lib/activity/filter";
import { formatAmount, formatCount } from "@/lib/format";
import type { Activity } from "@/types/activity";

import { ActivityRow } from "./ActivityRow";

type ActivityListProps = {
  activity: Activity[];
  now: string;
  portfolioNames?: Record<string, string>;
  filter?: ActivityFilter;
};

export function ActivityList({
  activity,
  now,
  portfolioNames,
  filter = "all",
}: ActivityListProps) {
  if (!activity.length) {
    return (
      <Card>
        <EmptyResults {...ACTIVITY_EMPTY[filter]} className="py-16" />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {groupByDay(activity, now).map(({ label, events }) => {
        const trades = summarizeDay(events);
        return (
          <section key={label} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-ink-400 text-sm font-medium">{label}</h2>
              {trades && (
                <span className="text-ink-400 text-xs tabular-nums">
                  {formatCount(trades.count, "trade")} ·{" "}
                  {formatAmount(trades.spend)} USDC
                </span>
              )}
            </div>
            <Card>
              {events.map(event => (
                <ActivityRow
                  key={event.id}
                  activity={event}
                  portfolioName={portfolioNames?.[event.portfolioId]}
                />
              ))}
            </Card>
          </section>
        );
      })}
    </div>
  );
}
