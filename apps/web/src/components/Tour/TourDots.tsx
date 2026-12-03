import { EASE } from "@/constants/components/tour/product-tour";
import { cn } from "@/lib/utils";

import { CHAPTERS } from "./steps";

// One dot for each chapter: the one the tour is in is long, the ones done are tinted
export function TourDots({ chapter }: { chapter: number }) {
  return (
    <ol
      aria-label={`${CHAPTERS[chapter]}, part ${chapter + 1} of ${CHAPTERS.length}`}
      className="flex items-center gap-1.5"
    >
      {CHAPTERS.map((name, index) => (
        <li
          key={name}
          aria-current={index === chapter ? "step" : undefined}
          style={{ transition: `width 400ms ${EASE}, background-color 300ms` }}
          className={cn(
            "h-1.5 rounded-full",
            index === chapter && "bg-brand w-7",
            index < chapter && "bg-brand/40 w-1.5",
            index > chapter && "bg-border-tertiary w-1.5"
          )}
        />
      ))}
    </ol>
  );
}
