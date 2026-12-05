import type { IconType } from "react-icons";
import {
  PiBriefcase,
  PiChartLineUp,
  PiCoins,
  PiHouse,
  PiPiggyBank,
} from "react-icons/pi";

import type { RouteId } from "@/config/routes";

type NavTab = { route: RouteId; icon: IconType };

// Home is where a strategy is started, so a phone needs no tab of its own for that. Activity opens from the bell.
export const MOBILE_TABS: NavTab[] = [
  { route: "home", icon: PiHouse },
  { route: "myPortfolio", icon: PiCoins },
  { route: "portfolios", icon: PiBriefcase },
  { route: "invest", icon: PiPiggyBank },
  { route: "markets", icon: PiChartLineUp },
];

// Kept to four. Home is behind the logo and activity behind the bell, so neither needs a tab.
export const HEADER_TABS: RouteId[] = [
  "myPortfolio",
  "portfolios",
  "invest",
  "markets",
];
