// What of the page can be seen above an on-screen keyboard, in pixels from the page's own edges
export type KeyboardArea = { top: number; bottom: number };

// Less than this is a browser's own bar coming and going, not a keyboard
const SHORTEST_KEYBOARD = 150;

type VisibleViewport = { height: number; offsetTop: number; scale: number };

export function computeKeyboardArea(
  pageHeight: number,
  { height, offsetTop, scale }: VisibleViewport
): KeyboardArea | undefined {
  // Zoomed in with two fingers, less is seen without anything covering the page
  if (scale > 1.01) return undefined;
  if (pageHeight - height < SHORTEST_KEYBOARD) return undefined;

  const bottom = Math.max(0, pageHeight - height - offsetTop);
  return { top: offsetTop, bottom };
}
