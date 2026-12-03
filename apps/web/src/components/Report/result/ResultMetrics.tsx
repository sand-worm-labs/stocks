import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import type { ResearchResult } from "@/lib/research/result";

// The four numbers that matter most to someone deciding whether to buy
export function ResultMetrics({
  metrics,
}: {
  metrics: ResearchResult["metrics"];
}) {
  return (
    <div
      data-tour="results-metrics"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      {metrics.map(({ label, value, note, help }) => (
        <Card
          raised
          key={label}
          className="flex flex-col gap-1 rounded-[14px] px-[18px] py-4"
        >
          <span className="text-ink-200 flex items-center gap-1.5 text-[13px] font-medium">
            {label}
            {help && <InfoTip label={label}>{help}</InfoTip>}
          </span>
          <span className="text-[30px] leading-9 font-semibold tracking-tight tabular-nums">
            {value}
          </span>
          {note && <span className="text-ink-400 text-xs">{note}</span>}
        </Card>
      ))}
    </div>
  );
}
