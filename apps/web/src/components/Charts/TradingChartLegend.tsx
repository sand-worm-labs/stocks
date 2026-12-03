import { Pill } from "@/components/ui/pill";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { Chip } from "@/hooks/use-compared-funds";
import type { BenchmarkLine } from "@/lib/benchmarks/compare";
import {
  MAX_COMPARED,
  type Slot,
  type View,
  VIEWS,
} from "@/lib/charts/trading";
import { formatPercent } from "@/lib/format";

import { BenchmarkPicker } from "./BenchmarkPicker";
import { ChipSlot } from "./ChipSlot";

type TradingChartLegendProps = {
  name: string;
  change: number;
  lines: BenchmarkLine[];
  picked: Slot[];
  chips: Chip[];
  isReducedMotion: boolean;
  view: View;
  onView: (view: View) => void;
  onToggle: (id: string) => void;
};

// Above the chart: the strategy against the funds picked to compare it with, a way to pick more, and what the chart shows
export function TradingChartLegend(props: TradingChartLegendProps) {
  const {
    name,
    change,
    lines,
    picked,
    chips,
    isReducedMotion,
    view,
    onView,
    onToggle,
  } = props;

  return (
    <div
      role="group"
      aria-label="Compare the strategy with"
      className="flex flex-wrap items-center gap-2"
    >
      <Pill
        dot="var(--color-primary)"
        detail={formatPercent(change, { signed: true })}
      >
        {name}
      </Pill>
      <span className="text-ink-400 text-xs">vs</span>
      <div className="flex flex-wrap items-center">
        {chips.map(({ id, color, open, immediate }) => {
          const line = lines.find(other => other.id === id);
          if (!line) return null;

          return (
            <ChipSlot
              key={id}
              open={open}
              immediate={immediate}
              reduced={isReducedMotion}
            >
              <Pill
                dot={color}
                title={line.fund}
                detail={formatPercent(line.change, { signed: true })}
                onRemove={() => onToggle(id)}
              >
                {line.name}
              </Pill>
            </ChipSlot>
          );
        })}
      </div>
      <BenchmarkPicker
        lines={lines}
        picked={picked}
        max={MAX_COMPARED}
        onToggle={onToggle}
      />
      <div className="ml-auto">
        <SegmentedControl
          label="What the chart shows"
          options={[...VIEWS]}
          value={view}
          onChange={onView}
        />
      </div>
    </div>
  );
}
