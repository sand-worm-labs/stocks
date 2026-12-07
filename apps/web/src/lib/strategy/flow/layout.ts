import type { BlockDisplay } from "./types";

export const INDENT = 44;
export const BLOCK_WIDTH = 780;
export const GAP = 14;

// How much room a box takes is guessed from its words and its tags, since the boxes are placed before they are drawn
const BAR = 52;
const LINE_LETTERS = 90;
const TAGS_PER_ROW = 8;

const EDITABLE_TAGS_PER_ROW = 6;
const EDITABLE_EXTRA_TAGS = 2;

export function computeHeight(
  { title, detail, chips }: BlockDisplay,
  isRoomy = false
) {
  const base =
    BAR +
    (Math.ceil((title.length * 1.2 + (detail?.length ?? 0)) / LINE_LETTERS) -
      1) *
      18;
  if (!chips) return base;
  if (!isRoomy) return base + 17 + Math.ceil(chips.length / TAGS_PER_ROW) * 26;

  const rows = Math.ceil(
    (chips.length + EDITABLE_EXTRA_TAGS) / EDITABLE_TAGS_PER_ROW
  );
  return base + 21 + rows * 34 + (rows - 1) * 8;
}
