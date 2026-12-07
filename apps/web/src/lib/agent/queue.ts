// How messages that waited are put into one, to be answered together

// The most the API takes in one message (MESSAGE_MAX_LENGTH in apps/api)
export const MESSAGE_MAX_LENGTH = 1000;

const BETWEEN = "\n\n";

export const asOneMessage = (texts: string[]) => texts.join(BETWEEN);

/// How many of those waiting, from the first, fit in one message. The first always goes, so one too long by itself is refused by
/// the API and said, not left waiting.
export function countThatFit(texts: string[]) {
  const tooMany = texts.findIndex((_, index) => {
    const together = asOneMessage(texts.slice(0, index + 1));
    return together.length > MESSAGE_MAX_LENGTH;
  });
  if (tooMany === -1) return texts.length;
  return Math.max(tooMany, 1);
}
