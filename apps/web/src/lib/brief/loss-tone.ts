// The colour of a loss limit, sliding from green at 0% to red at 20%. A fifth of the money gone is a bear market, so everything past it stays red.
const RED_AT = 20;
const GREEN_HUE = 120;

export function getLossColor(value: number): string {
  const share = Math.min(Math.max(value, 0) / RED_AT, 1);
  return `hsl(${Math.round(GREEN_HUE * (1 - share))} 75% 42%)`;
}
