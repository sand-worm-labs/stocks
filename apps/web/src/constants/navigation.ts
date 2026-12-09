import type { IconType } from "react-icons";
import {
  PiBriefcase,
  PiChartLineUp,
  PiClockCounterClockwise,
  PiCoins,
  PiHouse,
} from "react-icons/pi";

import type { RouteId } from "@/config/routes";

type NavTab = { route: RouteId; icon: IconType };

// Home is where a strategy is started, so a phone needs no tab of its own for that
export const MOBILE_TABS: NavTab[] = [
  { route: "home", icon: PiHouse },
  { route: "myPortfolio", icon: PiCoins },
  { route: "portfolios", icon: PiBriefcase },
  { route: "activity", icon: PiClockCounterClockwise },
  { route: "markets", icon: PiChartLineUp },
];

// Kept to four. Home is behind the logo, so it needs no tab.
export const HEADER_TABS: RouteId[] = [
  "myPortfolio",
  "portfolios",
  "activity",
  "markets",
];
