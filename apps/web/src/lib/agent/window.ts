// Where the agent's panel is and how big: docked to the right edge at a width the person chose, or floating where they put it. Only the
// sums are here, so they can be tested; sizes are in pixels.

export type Rect = { x: number; y: number; width: number; height: number };
export type Viewport = { width: number; height: number };
export type AgentWindowState = {
  mode: "docked" | "floating";
  width: number;
  rect?: Rect;
};

// Which sides a resize handle moves
export const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"] as const;
export type Edge = (typeof EDGES)[number];

// The narrow and wide ends sandworm-web's chat sidebar has, with room for the questions' card
export const DOCKED = { min: 320, max: 640, initial: 416 };
export const FLOATING = { minWidth: 320, minHeight: 380, height: 600 };
// What the page keeps beside a docked panel, and the gap around a floating one
const LEAST_PAGE = 520;
const MARGIN = 8;
// The desktop layout. Below it the panel is part of the page, and is neither dragged nor resized.
export const DESKTOP_WIDTH = 1024;

export const initialWindow: AgentWindowState = {
  mode: "docked",
  width: DOCKED.initial,
};

const clampValue = (value: number, least: number, most: number) =>
  Math.min(Math.max(value, least), Math.max(least, most));

export const clampDockedWidth = (width: number, viewport: Viewport) =>
  clampValue(
    width,
    DOCKED.min,
    Math.min(DOCKED.max, viewport.width - LEAST_PAGE)
  );

/// The window held inside the screen, so it can always be reached, even after the screen got smaller
export function clampRect(rect: Rect, viewport: Viewport): Rect {
  const width = clampValue(
    rect.width,
    FLOATING.minWidth,
    viewport.width - MARGIN * 2
  );
  const height = clampValue(
    rect.height,
    FLOATING.minHeight,
    viewport.height - MARGIN * 2
  );
  return {
    width,
    height,
    x: clampValue(rect.x, MARGIN, viewport.width - width - MARGIN),
    y: clampValue(rect.y, MARGIN, viewport.height - height - MARGIN),
  };
}

export const moveRect = (
  rect: Rect,
  dx: number,
  dy: number,
  viewport: Viewport
) => clampRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, viewport);

/// A side or corner dragged. The opposite side stays where it is, including once the smallest size is reached.
export function resizeRect(
  rect: Rect,
  edge: Edge,
  dx: number,
  dy: number,
  viewport: Viewport
): Rect {
  let left = rect.x;
  let top = rect.y;
  let right = rect.x + rect.width;
  let bottom = rect.y + rect.height;
  if (edge.includes("w"))
    left = clampValue(left + dx, MARGIN, right - FLOATING.minWidth);
  if (edge.includes("e"))
    right = clampValue(
      right + dx,
      left + FLOATING.minWidth,
      viewport.width - MARGIN
    );
  if (edge.includes("n"))
    top = clampValue(top + dy, MARGIN, bottom - FLOATING.minHeight);
  if (edge.includes("s"))
    bottom = clampValue(
      bottom + dy,
      top + FLOATING.minHeight,
      viewport.height - MARGIN
    );
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/// Where the panel first floats: by the bottom right corner, clear of the edges
export const createFirstRect = (width: number, viewport: Viewport) =>
  clampRect(
    {
      width,
      height: FLOATING.height,
      x: viewport.width - width - 24,
      y: viewport.height - FLOATING.height - 24,
    },
    viewport
  );

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/// What was kept in the browser, or the start when it is missing or not what this reads
export function readWindow(stored: string | null): AgentWindowState {
  try {
    const kept = JSON.parse(stored ?? "") as Partial<AgentWindowState>; // every field is checked below
    const { mode, width, rect } = kept;
    if ((mode !== "docked" && mode !== "floating") || !isNumber(width))
      return initialWindow;
    const isRect =
      rect && [rect.x, rect.y, rect.width, rect.height].every(isNumber);
    return { mode, width, rect: isRect ? rect : undefined };
  } catch {
    return initialWindow;
  }
}
