import localFont from "next/font/local";

// Azeret Mono (OFL), latin, weights 300 to 500 in one variable file. Same files as sandworm-web.
export const baseFont = localFont({
  src: "../../public/fonts/azeret-mono/AzeretMono-Latin-Variable.woff2",
  weight: "300 500",
  display: "swap",
  adjustFontFallback: false,
});

// Preloaded so Moderat arrives with the HTML instead of after the CSS is parsed.
export const preloadedFontPaths = [
  "/fonts/moderat/Moderat-Regular.woff2",
  "/fonts/moderat/Moderat-Medium.woff2",
] as const;

// Instrument Serif (OFL), latin, regular and italic: for the few big headings that should feel set, not typed.
export const displayFont = localFont({
  src: [
    {
      path: "../../public/fonts/instrument-serif/InstrumentSerif-Latin-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/instrument-serif/InstrumentSerif-Latin-Italic.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  display: "swap",
});

// Bricolage Grotesque (OFL), latin, one variable file. The typeface of a report on Sandworm and of its charts, so a strategy report reads the
// same as a notebook does.
export const reportFont = localFont({
  src: "../../public/fonts/bricolage/BricolageGrotesque-latin.woff2",
  weight: "400 700",
  display: "swap",
});

// Newsreader (OFL), latin, upright and italic: the words of a report, as Sandworm's report mode sets them.
export const proseFont = localFont({
  src: [
    {
      path: "../../public/fonts/newsreader/Newsreader-Latin-Variable.woff2",
      weight: "400 700",
      style: "normal",
    },
    {
      path: "../../public/fonts/newsreader/Newsreader-Latin-Italic.woff2",
      weight: "400 700",
      style: "italic",
    },
  ],
  display: "swap",
});
