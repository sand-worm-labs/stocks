// A chart library paints with values, not classes, so it reads the theme's tokens (`--ink-400`) out of the page
export const cssVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();
