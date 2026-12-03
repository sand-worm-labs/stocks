import { GAP, MARGIN, PAD } from "@/constants/components/tour/product-tour";

export type Rect = { top: number; left: number; width: number; height: number };
type Size = { width: number; height: number };

// Which edge of the card the arrow sits on, pointing at the thing the step is about
export type Side = "top" | "bottom" | "left" | "right" | "none";
type Placement = { x: number; y: number; side: Side; arrow: number };

// The arrow stays this far from the card's corners
const ARROW_INSET = 28;

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), Math.max(low, high));

export const sameRect = (a?: Rect, b?: Rect) =>
  a === b ||
  (!!a &&
    !!b &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height);

// The spotlight: the target with a little air around it, or nothing at the middle of the screen when a step points at nothing
export function spotlightOf(target: Rect | undefined, view: Size): Rect {
  if (!target)
    return { top: view.height / 2, left: view.width / 2, width: 0, height: 0 };
  return {
    top: target.top - PAD,
    left: target.left - PAD,
    width: target.width + PAD * 2,
    height: target.height + PAD * 2,
  };
}

// Where the card goes: under the target if it fits, else over it, else beside it, else at the foot of the screen
export function place(
  target: Rect | undefined,
  card: Size,
  view: Size
): Placement {
  const { width, height } = card;
  if (!target) {
    return {
      x: (view.width - width) / 2,
      y: Math.max(MARGIN, (view.height - height) / 2),
      side: "none",
      arrow: 0,
    };
  }

  const centreX = target.left + target.width / 2;
  const centreY = target.top + target.height / 2;
  const x = clamp(centreX - width / 2, MARGIN, view.width - width - MARGIN);
  const y = clamp(centreY - height / 2, MARGIN, view.height - height - MARGIN);
  const alongX = clamp(centreX - x, ARROW_INSET, width - ARROW_INSET);
  const alongY = clamp(centreY - y, ARROW_INSET, height - ARROW_INSET);

  const below = target.top + target.height + PAD + GAP;
  if (below + height + MARGIN <= view.height)
    return { x, y: below, side: "top", arrow: alongX };

  const above = target.top - PAD - GAP - height;
  if (above >= MARGIN) return { x, y: above, side: "bottom", arrow: alongX };

  const right = target.left + target.width + PAD + GAP;
  if (right + width + MARGIN <= view.width)
    return { x: right, y, side: "left", arrow: alongY };

  const left = target.left - PAD - GAP - width;
  if (left >= MARGIN) return { x: left, y, side: "right", arrow: alongY };

  return { x, y: view.height - height - MARGIN, side: "none", arrow: 0 };
}
