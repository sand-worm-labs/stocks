import { A_YEAR } from "@/constants/components/prompt-box/trading-mode-select"
import { TRADING_MODE_COOKIE, TRADING_MODE_OPTIONS } from "@/constants/portfolio"

export type TradingMode = (typeof TRADING_MODE_OPTIONS)[number]["value"]

// The choice lives in a cookie, which the server reads too. Reading it is reading the browser, so it is read as an outside source, and
// a change is announced to everything that is showing it.
const listeners = new Set<() => void>()

export const subscribeTradingMode = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener))

export function readTradingMode(): TradingMode {
  const saved = document.cookie.split("; ").find((part) => part.startsWith(`${TRADING_MODE_COOKIE}=`))
  return saved?.endsWith("=live") ? "live" : "testnet"
}

export function writeTradingMode(mode: TradingMode) {
  document.cookie = `${TRADING_MODE_COOKIE}=${mode}; path=/; max-age=${A_YEAR}; samesite=lax`
  listeners.forEach((listener) => listener())
}
