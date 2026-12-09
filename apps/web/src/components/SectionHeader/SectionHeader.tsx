import { AppLink } from "@/components/AppLink/AppLink";
import type { RouteId } from "@/config/routes";
import { cn } from "@/lib/utils";
import { textLinkHitClassName } from "@/styles/interactive";

type SectionHeaderProps = {
  title: string;
  meta?: string;
  link?: { route: RouteId; label: string };
};

export function SectionHeader({ title, meta, link }: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 className="text-lg font-medium">{title}</h2>
      {meta && <span className="text-ink-400 text-sm">{meta}</span>}
      {link && (
        <AppLink
          route={link.route}
          className={cn(
            "text-ink-400 hover:text-ink-100 text-sm font-medium transition-colors",
            textLinkHitClassName
          )}
        >
          {link.label}
        </AppLink>
      )}
    </div>
  );
}
