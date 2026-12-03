import { cn } from "@/lib/utils";

type SelectStrategyProps = {
  label: string;
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
  className?: string;
};

export function SelectStrategy({
  label,
  isChecked,
  onChange,
  className,
}: SelectStrategyProps) {
  return (
    // A table row would take the click as one to open the strategy
    <label
      className={cn(
        "flex size-10 cursor-pointer items-center justify-center",
        className
      )}
      onClick={event => event.stopPropagation()}
    >
      <input
        type="checkbox"
        aria-label={label}
        checked={isChecked}
        onChange={event => onChange(event.target.checked)}
        className="accent-primary size-4 cursor-pointer"
      />
    </label>
  );
}
