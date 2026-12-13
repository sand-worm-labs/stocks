import { ROUTES } from "@/config/routes";

// Pages anyone can look around without an account. Sending something from one of them asks the person to sign in.
const OPEN_PAGES: string[] = [
  ROUTES.home.path,
  ROUTES.portfolios.path,
  ROUTES.newPortfolio.path,
  ROUTES.brief.path,
  ROUTES.stockPicker.path,
  ROUTES.myPortfolio.path,
  ROUTES.activity.path,
  ROUTES.settings.path,
];

const MARKETS_PATH = ROUTES.markets.path;

export const isOpenPage = (pathname: string) =>
  OPEN_PAGES.includes(pathname) ||
  pathname === MARKETS_PATH ||
  pathname.startsWith(`${MARKETS_PATH}/`);
