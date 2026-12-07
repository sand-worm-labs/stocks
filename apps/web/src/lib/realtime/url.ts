import { MARKET_PATH } from "@/constants/realtime";

export const getRealtimeUrl = () =>
  process.env.REALTIME_WS_URL ??
  (process.env.NODE_ENV === "production" ? undefined : "ws://localhost:3002");

export const getMarketFeedUrl = () => {
  const base = getRealtimeUrl();
  return base ? new URL(MARKET_PATH, base).toString() : undefined;
};
