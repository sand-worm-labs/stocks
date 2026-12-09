import { PiCaretLeft, PiCaretRight, PiX } from "react-icons/pi";

import { BriefOrb } from "@/components/Brief/BriefOrb";
import { cn } from "@/lib/utils";

type QuestionHeaderProps = {
  // Which question is shown; the same as `total` on the review
  index: number;
  total: number;
  onGo: (index: number) => void;
  onClose: () => void;
};

const ICON_BUTTON =
  "hover:bg-hover-bg hover:text-ink-100 rounded-full p-1.5 transition-colors disabled:pointer-events-none disabled:opacity-30";

// Who is asking, how far along the person is, and the ways to move or leave
export function QuestionHeader({
  index,
  total,
  onGo,
  onClose,
}: QuestionHeaderProps) {
  const isReview = index === total;

  return (
    <header className="flex flex-col gap-4 px-5 pt-4">
      <div className="flex items-center gap-3">
        <BriefOrb className="block size-9 flex-none" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium">Set up your strategy</p>
          <p className="text-ink-400 text-xs tabular-nums">
            {isReview
              ? "Review your answers"
              : `Question ${index + 1} of ${total}`}
          </p>
        </div>
        <div className="text-ink-400 flex flex-none items-center">
          <button
            type="button"
            aria-label="Previous question"
            disabled={index === 0}
            onClick={() => onGo(index - 1)}
            className={ICON_BUTTON}
          >
            <PiCaretLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next question"
            disabled={isReview}
            onClick={() => onGo(index + 1)}
            className={ICON_BUTTON}
          >
            <PiCaretRight aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Close and answer in the chat"
            onClick={onClose}
            className={cn(ICON_BUTTON, "ml-1")}
          >
            <PiX aria-hidden="true" />
          </button>
        </div>
      </div>
      <div aria-hidden="true" className="flex gap-1.5">
        {Array.from({ length: total }, (_, step) => (
          <span
            key={step}
            className="bg-border-secondary dark:bg-border-tertiary h-1 flex-1 overflow-hidden rounded-full"
          >
            {step <= index && (
              // The grow-in and the colours' slow drift are both animations, so they sit on two spans
              <span className="animate-grow-x block h-full">
                <span className="bg-rainbow-gradient block h-full rounded-full" />
              </span>
            )}
          </span>
        ))}
      </div>
    </header>
  );
}
