import { PiCircleNotch } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { Pill } from "@/components/ui/pill";
import { cn } from "@/lib/utils";

type PickBarProps = {
  picks: { key: string; label: string; onRemove: () => void }[];
  isBusy: boolean;
  onClear: () => void;
  onContinue: () => void;
};

// What has been picked and the way on, under the list so neither is ever scrolled away. The picks stay on one line, so
// picking more never makes the panel taller.
export function PickBar({ picks, isBusy, onClear, onContinue }: PickBarProps) {
  const hasPicks = picks.length > 0;

  return (
    <div className="border-border-secondary dark:border-border-tertiary flex items-center gap-3 border-t p-3">
      <section
        aria-label="Your pick"
        className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto"
      >
        {picks.map(({ key, label, onRemove }) => (
          <Pill key={key} onRemove={onRemove} className="flex-none">
            {label}
          </Pill>
        ))}
        {!hasPicks && (
          <span className="text-ink-400 pl-1 text-sm">
            Pick something to continue
          </span>
        )}
      </section>
      {hasPicks && (
        <button
          type="button"
          onClick={onClear}
          className="text-ink-400 hover:text-ink-100 flex-none text-xs font-medium transition-colors"
        >
          Clear all
        </button>
      )}
      <button
        type="button"
        disabled={!hasPicks || isBusy}
        aria-busy={isBusy}
        onClick={onContinue}
        className={cn(
          buttonVariants({ intent: "dark", size: "compact" }),
          "flex-none gap-2 disabled:opacity-40",
          isBusy ? "disabled:cursor-wait" : "disabled:cursor-not-allowed"
        )}
      >
        {isBusy && (
          <PiCircleNotch aria-hidden="true" className="animate-spin" />
        )}
        Continue
      </button>
    </div>
  );
}
