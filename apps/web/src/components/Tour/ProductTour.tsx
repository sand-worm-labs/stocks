"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import {
  LEAVE,
  OPEN_TIMEOUT,
  PROGRESS_KEY,
  TOUR_EVENT,
} from "@/constants/components/tour/product-tour";
import { useMounted } from "@/hooks/use-mounted";
import { dismissWelcome } from "@/lib/onboarding/actions";

import { TOUR_STEPS } from "./steps";
import { TourView } from "./TourView";

function readSavedStep() {
  if (typeof window === "undefined") return 0;
  const saved = Number(window.sessionStorage.getItem(PROGRESS_KEY));
  return Number.isInteger(saved) && saved > 0 && saved < TOUR_STEPS.length
    ? saved
    : 0;
}

export function ProductTour({ initiallyOpen }: { initiallyOpen: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(initiallyOpen);
  const [index, setIndex] = useState(readSavedStep);
  const [pending, setPending] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);
  const mounted = useMounted();

  useEffect(() => {
    const start = () => {
      setIndex(0);
      setPending(null);
      setClosing(false);
      setOpen(true);
    };
    window.addEventListener(TOUR_EVENT, start);
    return () => window.removeEventListener(TOUR_EVENT, start);
  }, []);

  useEffect(() => {
    if (open) window.sessionStorage.setItem(PROGRESS_KEY, String(index));
  }, [open, index]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const finish = useCallback(
    (to?: string) => {
      void dismissWelcome();
      window.sessionStorage.removeItem(PROGRESS_KEY);
      setClosing(true);
      window.setTimeout(() => {
        setOpen(false);
        setClosing(false);
        setPending(null);
        if (to) router.push(to);
      }, LEAVE);
    },
    [router]
  );

  const goTo = useCallback(
    (to: number) => {
      const next = TOUR_STEPS[to];
      if (!next) return;
      if (next.route && next.route !== pathname) {
        setPending(to);
        router.push(next.route);
      } else {
        setPending(null);
        setIndex(to);
      }
    },
    [pathname, router]
  );

  if (pending !== null && TOUR_STEPS[pending]?.route === pathname) {
    setIndex(pending);
    setPending(null);
  }

  useEffect(() => {
    if (pending === null) return;
    const timer = window.setTimeout(() => {
      setIndex(pending);
      setPending(null);
    }, OPEN_TIMEOUT);
    return () => window.clearTimeout(timer);
  }, [pathname, pending]);

  const step = TOUR_STEPS[index];
  const busy = pending !== null;
  const onNext = useCallback(() => {
    if (busy) return;
    if (index < TOUR_STEPS.length - 1) goTo(index + 1);
    else finish(step?.action?.href);
  }, [busy, finish, goTo, index, step]);
  const onBack = useCallback(() => {
    if (!busy) goTo(Math.max(index - 1, 0));
  }, [busy, goTo, index]);
  const onSkip = useCallback(() => finish(), [finish]);

  if (!open || !mounted || !step) return null;

  return createPortal(
    <TourView
      step={step}
      index={index}
      total={TOUR_STEPS.length}
      isClosing={closing}
      isBusy={busy}
      onBack={onBack}
      onNext={onNext}
      onSkip={onSkip}
    />,
    document.body
  );
}
