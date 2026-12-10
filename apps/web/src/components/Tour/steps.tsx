import type { ReactNode } from "react";
import {
  PiChartLineUp,
  PiChatCircle,
  PiCoins,
  PiFileText,
  PiGlobe,
  PiListBullets,
  PiListChecks,
  PiNotebook,
  PiSquaresFour,
} from "react-icons/pi";

import { env } from "env.mjs";

import { TourMap, type TourPart } from "./TourMap";

export type TourStep = {
  id: string;
  chapter: number;
  route?: string;
  target?: string;
  title: string;
  text: string;
  visual?: ReactNode;
  mark?: boolean;
  more?: { label: string; href: string };
  action?: { label: string; href: string };
};

const WORKSPACE: TourPart[] = [
  {
    icon: PiListBullets,
    tint: "text-sky-500",
    label: "Strategies",
    note: "Every one you've made, and a new one",
  },
  {
    icon: PiChatCircle,
    tint: "text-violet-500",
    label: "Chat",
    note: "Ask the agent, answer its questions",
  },
  {
    icon: PiSquaresFour,
    tint: "text-amber-500",
    label: "Studio",
    note: "Rules, results, stocks and sources",
  },
];

// The same names, icons and colours as the studio's own tiles
const STUDIO: TourPart[] = [
  {
    icon: PiListChecks,
    tint: "text-violet-500",
    label: "Rules",
    note: "What it buys, sells and never does",
  },
  {
    icon: PiNotebook,
    tint: "text-sky-500",
    label: "Research",
    note: "The agent's working notebook",
  },
  {
    icon: PiChartLineUp,
    tint: "text-emerald-500",
    label: "Backtest",
    note: "How it did on past prices",
  },
  {
    icon: PiFileText,
    tint: "text-amber-500",
    label: "Report",
    note: "The verdict, before you trade",
  },
  {
    icon: PiCoins,
    tint: "text-rose-500",
    label: "Stocks",
    note: "What it's about, to research one",
  },
  {
    icon: PiGlobe,
    tint: "text-teal-500",
    label: "Sources",
    note: "The web pages read for it",
  },
];

export const CHAPTERS = [
  "Get started",
  "Start a strategy",
  "Design and test",
  "Around the app",
  "Before you trade",
];

export const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    chapter: 0,
    mark: true,
    title: "Welcome to Sandworm Stocks",
    // A blank line is a new paragraph
    text: "Sandworm Stocks is an automated investing platform that buys and sells stocks for you based on a plan you choose or create.\n\nTest different plans, pick one you like, invest your money, and let our AI handle the trades.",
    more: {
      label: "Learn more",
      href:
        env.NEXT_PUBLIC_LEARN_MORE_URL ?? `${env.NEXT_PUBLIC_LANDING_URL}/blog`,
    },
  },
  {
    id: "idea",
    chapter: 1,
    route: "/strategies/new/brief",
    target: "idea-box",
    title: "Write the idea in plain words",
    text: "Like “Grow 500 USDC with robotics, max 20% in one stock”. Send it, and the chat asks about anything you left out. You can pick the AI model here too. The Sandworm logo brings you back to this page.",
  },
  {
    id: "picker",
    chapter: 1,
    route: "/strategies/new/stocks",
    target: "start-tabs",
    title: "Or pick what to build around",
    text: "Take whole categories or single stocks, then press Continue. The search looks through both.",
  },
  {
    id: "workspace",
    chapter: 2,
    title: "Each strategy gets a workspace",
    text: "It opens as soon as you start one. The three parts sit side by side, or behind tabs on a phone.",
    visual: <TourMap parts={WORKSPACE} />,
  },
  {
    id: "studio",
    chapter: 2,
    title: "Check, test, then trade",
    text: "Check the rules, then press Run backtest in the Studio. When the report is ready, Review and trade appears above the Studio.",
    visual: <TourMap parts={STUDIO} />,
  },
  {
    id: "strategies",
    chapter: 3,
    route: "/strategies",
    target: "nav-portfolios",
    title: "Your strategies and your money",
    text: "Every strategy is kept under Strategies, and listed beside the one you are in. Once one is trading, its Studio has Overview and Activity too. Portfolio adds up your money and every stock you hold.",
  },
  {
    id: "activity",
    chapter: 3,
    route: "/activity",
    target: "nav-activity",
    title: "What your agent did",
    text: "Every check, trade and alert is kept here, newest first, with the receipt for each trade. Filter it to just alerts or just trades.",
  },
  {
    id: "markets",
    chapter: 3,
    route: "/markets",
    target: "nav-markets",
    title: "Watch the market",
    text: "Live prices and trades, filtered by category or issuer. Summary shows the bigger picture, and each stock has a page of its own.",
  },
  {
    id: "funds",
    chapter: 4,
    route: "/markets",
    target: "faucet",
    title: "Get test USDC",
    text: "You trade with test money on Base Sepolia, free from this button. Next to it are your notifications, settings and wallet.",
  },
  {
    id: "go",
    chapter: 4,
    route: "/",
    mark: true,
    title: "You're ready",
    text: "Nothing is bought or sold until you've reviewed and signed it. You can replay this tour from Settings.",
    action: { label: "Start a strategy", href: "/strategies/new/brief" },
  },
];
