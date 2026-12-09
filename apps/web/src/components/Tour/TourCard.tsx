import type { Ref } from "react";
import { PiArrowRight, PiCircleNotch } from "react-icons/pi";

import { SandwormLogo } from "@/components/SandwormLogo/SandwormLogo";
import { BUTTON } from "@/constants/components/tour/product-tour";
import { cn } from "@/lib/utils";

import type { Side } from "./layout";
import { CHAPTERS, type TourStep } from "./steps";
import { TourDots } from "./TourDots";

const EDGES = ["top", "bottom", "left", "right"] as const;

const EDGE_CLASSNAME = {
  top: "-top-1.5 border-t border-l",
  bottom: "-bottom-1.5 border-r border-b",
  left: "-left-1.5 border-b border-l",
  right: "-right-1.5 border-t border-r",
};

type TourCardProps = {
  step: TourStep;
  index: number;
  total: number;
  isBusy: boolean;
  // Which edge the arrow shows on, and how far along it, when the step points at something
  arrowSide: Side;
  arrowOffset: number;
  isPointing: boolean;
  height: number | undefined;
  measure: Ref<HTMLDivElement>;
  // A CSS transition that moves these properties along with the card, or none when motion is off
  glide: (properties: string[], extra?: string) => string;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
};

// The arrow is on all four edges and only the one facing the target is shown, so it can slide round as the card moves
function Arrows({
  side,
  offset,
  isPointing,
  glide,
}: Pick<TourCardProps, "glide"> & {
  side: Side;
  offset: number;
  isPointing: boolean;
}) {
  return EDGES.map(edge => {
    const along = edge === "top" || edge === "bottom" ? "left" : "top";
    return (
      <span
        key={edge}
        aria-hidden="true"
        className={cn(
          "bg-block-surface border-border-secondary dark:border-border-tertiary absolute size-3 rotate-45",
          EDGE_CLASSNAME[edge]
        )}
        style={{
          [along]: offset - 6,
          opacity: isPointing && side === edge ? 1 : 0,
          transition: glide([along], "opacity 250ms ease"),
        }}
      />
    );
  });
}

function Buttons({
  step,
  index,
  isBusy,
  isLast,
  onBack,
  onNext,
  onSkip,
}: Pick<
  TourCardProps,
  "step" | "index" | "isBusy" | "onBack" | "onNext" | "onSkip"
> & { isLast: boolean }) {
  const label = isLast ? (step.action?.label ?? "Done") : "Next";
  return (
    <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
      {!isLast && (
        <button
          type="button"
          onClick={onSkip}
          className={cn(BUTTON, "text-ink-100 hover:text-ink-400 px-3")}
        >
          Skip
        </button>
      )}
      {index > 0 && (
        <button
          type="button"
          onClick={onBack}
          disabled={isBusy}
          className={cn(
            BUTTON,
            "border-border-tertiary text-ink-100 hover:bg-hover-bg border"
          )}
        >
          Back
        </button>
      )}
      <button
        type="button"
        onClick={onNext}
        aria-busy={isBusy}
        className={cn(
          BUTTON,
          "bg-base-400 px-5 text-white hover:opacity-85 dark:bg-white dark:text-black"
        )}
      >
        {isBusy ? "Opening" : label}
        {isBusy ? (
          <PiCircleNotch
            aria-hidden="true"
            size={16}
            className="animate-spin"
          />
        ) : (
          <PiArrowRight aria-hidden="true" size={16} />
        )}
      </button>
    </div>
  );
}

export function TourCard(props: TourCardProps) {
  const {
    step,
    index,
    total,
    height,
    measure,
    glide,
    arrowSide,
    arrowOffset,
    isPointing,
  } = props;
  const isLast = index === total - 1;

  return (
    <div className="animate-fade-up bg-block-surface border-border-secondary dark:border-border-tertiary relative rounded-[28px] border shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
      <Arrows
        side={arrowSide}
        offset={arrowOffset}
        isPointing={isPointing}
        glide={glide}
      />

      <div
        className="overflow-hidden rounded-[28px]"
        style={{ height, transition: glide(["height"]) }}
      >
        <div ref={measure}>
          <div key={step.id} className="animate-fade-up px-7 pt-7">
            {step.mark ? (
              <span className="mb-4 block">
                <SandwormLogo size={44} />
              </span>
            ) : (
              <p className="text-ink-400 mb-1.5 text-xs font-medium tracking-wide uppercase">
                {CHAPTERS[step.chapter]} · {index + 1} of {total}
              </p>
            )}
            <h2
              id="tour-title"
              className="text-ink-100 text-[19px] leading-6 font-normal tracking-tight"
            >
              {step.title}
            </h2>
            <div
              id="tour-text"
              className="text-ink-400 mt-1.5 flex flex-col gap-3 text-[15px] leading-6"
            >
              {step.text.split("\n\n").map(paragraph => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {step.more && (
                <a
                  href={step.more.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-ink dark:text-primary w-fit font-medium hover:underline"
                >
                  {step.more.label} ↗
                </a>
              )}
            </div>
            {step.visual}
          </div>

          {/* On a phone the dots have a line of their own, so a long button never has to wrap its words */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-4 px-7 pt-6 pb-6">
            <div className="flex w-full justify-center sm:w-auto">
              <TourDots chapter={step.chapter} />
            </div>
            <Buttons {...props} isLast={isLast} />
          </div>
        </div>
      </div>
    </div>
  );
}
