"use client";

import { useEffect, useRef, useState } from "react";

import {
  CARD_WIDTH,
  EASE,
  LEAVE,
  MARGIN,
  MOVE,
} from "@/constants/components/tour/product-tour";
import { useElementHeight } from "@/hooks/use-element-height";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { useViewport } from "@/hooks/use-viewport";

import { computeSpotlight, place } from "./layout";
import type { TourStep } from "./steps";
import { TourCard } from "./TourCard";
import { useTargetRect } from "./useTargetRect";
import { useTourKeys } from "./useTourKeys";

type TourViewProps = {
  step: TourStep;
  index: number;
  total: number;
  isClosing: boolean;
  isBusy: boolean;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
};

// The dimmed page with the spotlight on the step's target, and the card beside it
export function TourView({
  step,
  index,
  total,
  isClosing,
  isBusy,
  onBack,
  onNext,
  onSkip,
}: TourViewProps) {
  const viewport = useViewport();
  const isReducedMotion = usePrefersReducedMotion();
  const move = isReducedMotion ? 0 : MOVE;
  const target = useTargetRect(step.target, !isReducedMotion);
  const [height, measure] = useElementHeight();
  const card = useRef<HTMLDivElement>(null);

  // The card is drawn where it belongs before it is allowed to glide, so it doesn't slide in from the corner
  const [isSettled, setIsSettled] = useState(false);
  useEffect(() => {
    if (height === undefined || isSettled) return;
    const frame = requestAnimationFrame(() => setIsSettled(true));
    return () => cancelAnimationFrame(frame);
  }, [height, isSettled]);

  useEffect(() => card.current?.focus({ preventScroll: true }), [index]);
  useTourKeys({
    card,
    index,
    isLast: index === total - 1,
    onBack,
    onNext,
    onSkip,
  });

  const buildTransition = (properties: string[], extra?: string) => {
    if (!isSettled || move === 0) return "none";
    return [
      ...properties.map(property => `${property} ${move}ms ${EASE}`),
      ...(extra ? [extra] : []),
    ].join(", ");
  };

  const width = Math.min(CARD_WIDTH, viewport.width - MARGIN * 2);
  const { x, y, side, arrow } = place(
    target,
    { width, height: height ?? 0 },
    viewport
  );

  return (
    <div
      className="font-body fixed inset-0 z-[70]"
      style={{
        opacity: isClosing ? 0 : 1,
        transition: `opacity ${LEAVE}ms ease-out`,
      }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 backdrop-blur-[3px]"
        style={{ opacity: target ? 0 : 1, transition: "opacity 450ms ease" }}
      />
      <div
        aria-hidden="true"
        className="absolute rounded-xl"
        style={{
          ...computeSpotlight(target, viewport),
          boxShadow: `0 0 0 2px rgb(255 255 255 / ${target ? 0.55 : 0}), 0 0 0 100vmax rgb(8 8 12 / 0.58)`,
          transition: buildTransition(
            ["top", "left", "width", "height"],
            "box-shadow 350ms ease"
          ),
        }}
      />

      <div
        ref={card}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        className="absolute top-0 left-0 outline-none"
        style={{
          width,
          opacity: height === undefined ? 0 : 1,
          transform: `translate3d(${x}px, ${y}px, 0)`,
          transition: buildTransition(["transform"]),
        }}
      >
        <TourCard
          step={step}
          index={index}
          total={total}
          isBusy={isBusy}
          arrowSide={side}
          arrowOffset={arrow}
          isPointing={!!target}
          height={height}
          measure={measure}
          glide={buildTransition}
          onBack={onBack}
          onNext={onNext}
          onSkip={onSkip}
        />
      </div>
    </div>
  );
}
