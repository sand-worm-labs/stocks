import {
  PiChartLineUp,
  PiCoins,
  PiFileText,
  PiGlobe,
  PiListBullets,
  PiListChecks,
  PiNotebook,
  PiSquaresFour,
} from "react-icons/pi";

// The studio's sections, the same for a strategy while it is designed and after
export const STUDIO_SECTION = {
  rules: {
    id: "rules",
    label: "Rules",
    icon: PiListChecks,
    tint: "text-violet-500",
  },
  research: {
    id: "research",
    label: "Research",
    icon: PiNotebook,
    tint: "text-sky-500",
  },
  backtest: {
    id: "backtest",
    label: "Backtest",
    icon: PiChartLineUp,
    tint: "text-emerald-500",
  },
  report: {
    id: "report",
    label: "Report",
    icon: PiFileText,
    tint: "text-amber-500",
  },
  stocks: {
    id: "stocks",
    isTab: true,
    label: "Stocks",
    icon: PiCoins,
    tint: "text-rose-500",
  },
  sources: {
    id: "sources",
    isTab: true,
    label: "Sources",
    icon: PiGlobe,
    tint: "text-teal-500",
  },
};

// The two more that a strategy has once it trades
export const TRADING_SECTION = {
  overview: {
    id: "overview",
    label: "Overview",
    icon: PiSquaresFour,
    tint: "text-primary",
  },
  activity: {
    id: "activity",
    label: "Activity",
    icon: PiListBullets,
    tint: "text-orange-500",
  },
};

export const BACKTEST_LABEL = "Run backtest";

export const DRAFT_STATUS = { label: "Draft", tone: "warning" } as const;

// For a section with nothing to open in it yet
export const toLockedSection = <Section extends object>(section: Section) => ({
  ...section,
  isLocked: true,
  content: null,
});
