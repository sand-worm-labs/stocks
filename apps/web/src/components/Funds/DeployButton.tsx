import { buttonVariants } from "@/components/Button/Button";
import { Badge } from "@/components/ui/badge";

// Shown ahead of the contracts being deployed, so it cannot be pressed and says why
export function DeployButton({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3">
      <Badge tone="info">Coming soon</Badge>
      <button
        type="button"
        disabled
        className={buttonVariants({
          intent: "dark",
          size: "compact",
          className: "h-11 disabled:opacity-50",
        })}
      >
        {label}
      </button>
    </div>
  );
}
