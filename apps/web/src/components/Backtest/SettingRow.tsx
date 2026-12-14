import type { ReactNode } from "react";

type SettingRowProps = {
  label: string;
  // Who chose what is shown, such as "you" or "standard"
  by?: string;
  // One line on why
  why: string;
  isWarning?: boolean;
  children: ReactNode;
};

// One setting of a test: what it is, who chose it, the control and the reason
export function SettingRow({
  label,
  by,
  why,
  isWarning,
  children,
}: SettingRowProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{label}</span>
        {by && <span className="text-ink-400 text-xs">{by}</span>}
      </p>
      {children}
      <p
        className={
          isWarning
            ? "text-xs text-amber-700 dark:text-amber-400"
            : "text-ink-400 text-xs"
        }
      >
        {why}
      </p>
    </div>
  );
}
