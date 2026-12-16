import { type ReactNode, Suspense } from "react";

import { LiveMarketProvider } from "@/components/Markets/LiveMarket";
import { PriceTicker } from "@/components/Markets/PriceTicker";
import { ResearchWatcher } from "@/components/Research/ResearchWatcher";
import { SandwormConnectNotice } from "@/components/SandwormConnect/SandwormConnectNotice";
import { NetworkFollowsWallet } from "@/components/scaffold-eth/NetworkFollowsWallet";
import { AppShell } from "@/components/Shell/AppShell";
import { ProductTour } from "@/components/Tour/ProductTour";
import { Toaster } from "@/components/ui/sonner";
import { StrategyListProvider } from "@/components/Workspace/StrategyListContext";
import { TICKER_TOKENS } from "@/constants/markets";
import { getActivity } from "@/lib/activity/source";
import { getAllPoolQuotes } from "@/lib/markets/pools";
import { getBaseTokens } from "@/lib/markets/tokens";
import { toNotifications } from "@/lib/notifications/notifications";
import { getNotificationState } from "@/lib/notifications/source";
import { getPortfolios } from "@/lib/portfolios/source";
import { getMarketFeedUrl } from "@/lib/realtime/url";
import { getSession } from "@/lib/session/source";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [session, tokens, activity, notificationState, portfolios] =
    await Promise.all([
      getSession(),
      getBaseTokens(),
      getActivity(),
      getNotificationState(),
      getPortfolios(),
    ]);
  const strategies = portfolios
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ id, name, status }) => ({ id, name, status }));
  const pools = await getAllPoolQuotes(tokens.map(({ address }) => address));

  return (
    <LiveMarketProvider initialPools={pools} url={getMarketFeedUrl()}>
      <AppShell
        session={session}
        notifications={toNotifications(activity)}
        notificationState={notificationState}
        ticker={
          <PriceTicker
            tokens={tokens
              .slice(0, TICKER_TOKENS)
              .map(({ id, address, symbol, image, price, change24h }) => ({
                id,
                address,
                symbol,
                image,
                price,
                change24h,
              }))}
          />
        }
      >
        <StrategyListProvider strategies={strategies}>
          {children}
        </StrategyListProvider>
      </AppShell>
      <ProductTour initiallyOpen={session.welcomePending} />
      <NetworkFollowsWallet />
      <ResearchWatcher />
      {/* It reads the address, which a page drawn on the server has to wait for */}
      <Suspense>
        <SandwormConnectNotice />
      </Suspense>
      <Toaster />
    </LiveMarketProvider>
  );
}
