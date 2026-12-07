import { buttonVariants } from "@/components/Button/Button";
import type { Position } from "@/types/invest";

type PositionBoxProps = {
  position: Position;
  isBusy: boolean;
  onClaim: () => void;
  onCancel: () => void;
  onLeave: () => void;
  onAllow: (amount: number) => void;
};

const SMALL = buttonVariants({
  intent: "outline",
  size: "compact",
  className: "h-9 flex-none px-4 disabled:opacity-50",
});

// What the person already has in it, with what can be done about each part
export function PositionBox({
  position,
  isBusy,
  onClaim,
  onCancel,
  onLeave,
  onAllow,
}: PositionBoxProps) {
  const { hasShares, value, waiting = 0, toCollect = 0 } = position;
  const { toAllow = 0 } = position;
  if (!hasShares && !waiting && !toCollect) return null;

  const renderRow = (
    label: string,
    amount: string,
    action: string,
    run: () => void
  ) => (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">
        {label} <span className="font-medium tabular-nums">{amount}</span>
      </span>
      <button type="button" disabled={isBusy} onClick={run} className={SMALL}>
        {action}
      </button>
    </div>
  );

  return (
    <div className="bg-hover-bg flex flex-col gap-2 rounded-2xl p-3 dark:bg-white/5">
      {hasShares &&
        renderRow(
          "Yours",
          value === undefined ? "" : `${value.toFixed(2)} USDC`,
          "Take out",
          onLeave
        )}
      {toAllow > 0 &&
        renderRow(
          "Waiting for your OK",
          `${toAllow.toFixed(2)} USDC`,
          "Allow buying",
          () => onAllow(toAllow)
        )}
      {toCollect > 0 &&
        renderRow("Ready", `${toCollect.toFixed(2)} USDC`, "Collect", onClaim)}
      {waiting > 0 &&
        renderRow(
          "Waiting",
          `${waiting.toFixed(2)} USDC`,
          "Take back",
          onCancel
        )}
    </div>
  );
}
