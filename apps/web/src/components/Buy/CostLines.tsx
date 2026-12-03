import { formatAmount } from "@/lib/format";

type CostLinesProps = {
  lines: { label: string; value: string }[];
  total: number;
};

export function CostLines({ lines, total }: CostLinesProps) {
  return (
    <dl className="flex flex-col gap-1.5 text-[13px]">
      {lines.map(({ label, value }) => (
        <div key={label} className="text-ink-200 flex justify-between gap-3">
          <dt>{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
      <div className="border-border-secondary dark:border-border-tertiary flex justify-between gap-3 border-t pt-2 font-medium">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatAmount(total)} USDC</dd>
      </div>
    </dl>
  );
}
