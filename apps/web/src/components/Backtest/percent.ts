// A fraction as the percent a person types, and back

export const toPercent = (fraction?: number) =>
  fraction === undefined ? undefined : Number((fraction * 100).toFixed(4));

export const toFraction = (percent?: number) =>
  percent === undefined ? undefined : percent / 100;
