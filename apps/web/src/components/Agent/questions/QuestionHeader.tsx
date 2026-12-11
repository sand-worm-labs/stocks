import { PiCaretLeft, PiCaretRight, PiX } from "react-icons/pi";

import { cn } from "@/lib/utils";

type QuestionHeaderProps = {
  title: string;
  // Which question is shown; the same as `total` on the review
  index: number;
  total: number;
  onGo: (index: number) => void;
  onClose: () => void;
};

const ICON_BUTTON =
  "hover:bg-hover-bg hover:text-ink-100 rounded-full p-1 transition-colors disabled:pointer-events-none disabled:opacity-30";

// What is asked, how far along the person is, and the ways to move or leave
export function QuestionHeader({
  title,
  index,
  total,
  onGo,
  onClose,
}: QuestionHeaderProps) {
  const isReview = index === total;

  return (
    <header className="flex items-start gap-3 px-4 pt-3 pb-1">
      <h3 className="min-w-0 flex-1 text-sm leading-6 font-medium text-balance">
        {title}
      </h3>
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
        <span className="text-xs tabular-nums">
          {isReview ? "Review" : `${index + 1} of ${total}`}
        </span>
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
    </header>
  );
}
