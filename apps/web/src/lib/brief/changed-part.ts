// What a figure is written with: its digits, its sign, its percent or currency mark
const FIGURE = /[\d.,%$+\-−–]/;
const TRAILING_PUNCTUATION = /[.,;:]+$/;

/// What a rewrite of the brief changed, as the words of the new text that the old one didn't have: "−10%" where only the loss limit
/// moved. Nothing when the two are the same.
export function findChangedPart(before: string, after: string) {
  if (before === after) return "";

  let start = 0;
  while (
    start < before.length &&
    start < after.length &&
    before[start] === after[start]
  )
    start++;

  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++;

  // Widened over the whole figure, so "2" becoming "10" reads as "−10%" and not "10", but never into the words beside it
  let from = start;
  let to = after.length - end;
  while (from > 0 && FIGURE.test(after[from - 1] ?? "")) from--;
  while (to < after.length && FIGURE.test(after[to] ?? "")) to++;

  return after.slice(from, to).replace(TRAILING_PUNCTUATION, "").trim();
}
