import type { ReactNode } from "react";

import { NotificationsProvider } from "@/components/Notifications/NotificationsProvider";
import {
  NO_NOTIFICATION_STATE,
  type Notification,
  type NotificationState,
} from "@/lib/notifications/notifications";
import type { Session } from "@/types/session";

import { AppHeader } from "./AppHeader";
import { BottomNav } from "./BottomNav";

const NO_NOTIFICATIONS: Notification[] = [];

type AppShellProps = {
  session: Session;
  children: ReactNode;
  ticker?: ReactNode;
  notifications?: Notification[];
  notificationState?: NotificationState;
};

export function AppShell({
  session,
  children,
  ticker,
  notifications = NO_NOTIFICATIONS,
  notificationState = NO_NOTIFICATION_STATE,
}: AppShellProps) {
  return (
    <NotificationsProvider
      notifications={notifications}
      initialState={notificationState}
      now={session.now}
    >
      <div className="font-body has-[[data-workspace]]:bg-workspace flex min-h-dvh flex-col">
        <div className="sticky top-0 z-40 select-none">
          <AppHeader session={session} />
          {/* The workspace needs the height */}
          <div className="[body:has([data-workspace])_&]:hidden">{ticker}</div>
        </div>
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 pb-[calc(5rem+env(safe-area-inset-bottom))] md:px-10 md:pt-8 md:pb-16 [body:has([data-workspace])_&]:max-w-none [body:has([data-workspace])_&]:px-2 [body:has([data-workspace])_&]:pt-0 [body:has([data-workspace])_&]:pb-3 md:[body:has([data-workspace])_&]:px-3">
          {children}
        </main>
        <BottomNav />
      </div>
    </NotificationsProvider>
  );
}
