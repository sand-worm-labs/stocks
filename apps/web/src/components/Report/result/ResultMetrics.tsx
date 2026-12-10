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
    // Four across only when the panel has room, however wide the window is: a label that wraps drops its number below the others
    <div className="@container">
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        {metrics.map(({ label, value, note, help }) => (
          <Card
            raised
            key={label}
            className="flex flex-col gap-0.5 rounded-xl px-4 py-3.5"
          >
            <span className="text-ink-200 flex items-center gap-1.5 text-[13px] font-medium">
              {label}
              {help && <InfoTip label={label}>{help}</InfoTip>}
            </span>
            <span className="text-[28px] leading-9 font-semibold tracking-tight tabular-nums">
              {value}
            </span>
            {note && <span className="text-ink-400 text-xs">{note}</span>}
          </Card>
        ))}
      </div>
    </div>
  );
}
