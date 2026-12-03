import { ChartTooltip, type TooltipRow } from "./ChartTooltip";

const TOOLTIP_WIDTH = 224;

export type Tip = {
  x: number;
  y: number;
  width: number;
  title: string;
  rows: TooltipRow[];
  footer?: string;
};

// A pulsing dot on the end of the strategy's line, where it is now
export function EndDot({ x, y }: { x: number; y: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ left: x - 7, top: y - 7 }}
      className="pointer-events-none absolute flex size-3.5 items-center justify-center"
    >
      <span className="bg-mark absolute inline-flex size-full animate-ping rounded-full opacity-50" />
      <span className="bg-mark dark:border-primary-tint-50 relative block size-3 rounded-full border-2 border-white" />
    </span>
  );
}

// Follows the pointer, and stays inside the chart on the right
export function FloatingTooltip({ tip }: { tip: Tip }) {
  const left = Math.max(0, Math.min(tip.x + 16, tip.width - TOOLTIP_WIDTH));
  return (
    <div
      style={{ left, top: Math.max(tip.y - 24, 0) }}
      className="pointer-events-none absolute z-10"
    >
      <ChartTooltip title={tip.title} rows={tip.rows} footer={tip.footer} />
    </div>
  );
}
