// The colour of a loss limit, sliding from green at 0% to red at 20%. A fifth of the money gone is a bear market, so everything past it stays red.
const RED_AT = 20;
const GREEN_HUE = 120;

function getLossHue(value: number): number {
  const share = Math.min(Math.max(value, 0) / RED_AT, 1);
  return Math.round(GREEN_HUE * (1 - share));
}

// For a fill, a line or big numbers. How light it is comes from the theme, so it stays clear on dark as well.
export function getLossColor(value: number): string {
  return `hsl(${getLossHue(value)} 75% var(--loss-lightness))`;
}

// For small text, which needs a darker (light mode) or lighter (dark mode) shade of the same hue to be read
export function getLossInk(value: number): string {
  return `hsl(${getLossHue(value)} 75% var(--loss-ink-lightness))`;
}
