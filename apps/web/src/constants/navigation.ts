import type { IconType } from "react-icons";
import {
  PiBasket,
  PiBriefcase,
  PiChartLineUp,
  PiChartPieSlice,
  PiClockCounterClockwise,
  PiCoins,
  PiHouse,
} from "react-icons/pi";

import type { RouteId } from "@/config/routes";

type NavTab = { route: RouteId; icon: IconType; hasAlertCount?: boolean };

const HOME: NavTab = { route: "home", icon: PiHouse };
const PORTFOLIOS: NavTab = { route: "portfolios", icon: PiBriefcase };
const BASKETS: NavTab = { route: "baskets", icon: PiBasket };
const FUNDS: NavTab = { route: "funds", icon: PiChartPieSlice };
const MY_PORTFOLIO: NavTab = { route: "myPortfolio", icon: PiCoins };
const MARKETS: NavTab = { route: "markets", icon: PiChartLineUp };
const ACTIVITY: NavTab = {
  route: "activity",
  icon: PiClockCounterClockwise,
  hasAlertCount: true,
};

export const SECTIONS: NavTab[] = [
  HOME,
  MY_PORTFOLIO,
  PORTFOLIOS,
  BASKETS,
  FUNDS,
  MARKETS,
  ACTIVITY,
];

// Home is where a strategy is started, so a phone needs no tab of its own for that
export const MOBILE_TABS: NavTab[] = [
  HOME,
  MY_PORTFOLIO,
  PORTFOLIOS,
  MARKETS,
  ACTIVITY,
];
