import type { IconType } from "react-icons";
import {
  PiBasket,
  PiBriefcase,
  PiChartLineUp,
  PiChartPieSlice,
  PiClockCounterClockwise,
  PiCoins,
  PiHouse,
  PiPlus,
} from "react-icons/pi";

import type { RouteId } from "@/config/routes";

type NavTab = { route: RouteId; icon: IconType; hasAlertCount?: boolean };

const HOME: NavTab = { route: "home", icon: PiHouse };
const PORTFOLIOS: NavTab = { route: "portfolios", icon: PiBriefcase };
const BASKETS: NavTab = { route: "baskets", icon: PiBasket };
const FUNDS: NavTab = { route: "funds", icon: PiChartPieSlice };
const HOLDINGS: NavTab = { route: "holdings", icon: PiCoins };
const MARKETS: NavTab = { route: "markets", icon: PiChartLineUp };
const ACTIVITY: NavTab = {
  route: "activity",
  icon: PiClockCounterClockwise,
  hasAlertCount: true,
};

export const SECTIONS: NavTab[] = [
  HOME,
  PORTFOLIOS,
  BASKETS,
  FUNDS,
  HOLDINGS,
  MARKETS,
  ACTIVITY,
];

export const MOBILE_TABS: NavTab[] = [
  HOME,
  PORTFOLIOS,
  { route: "newPortfolio", icon: PiPlus },
  MARKETS,
  ACTIVITY,
];
