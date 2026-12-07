"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
} from "react";

import {
  saveNotificationState,
  useNotificationState,
} from "@/hooks/use-notification-state";
import {
  archiveNotification,
  listArchived,
  archiveReadItems,
  listInbox,
  isArchived,
  isUnread,
  markAllRead,
  markRead,
  type Notification,
  type NotificationState,
  restoreOne,
  countUnread,
} from "@/lib/notifications/notifications";

type Notifications = {
  inbox: Notification[];
  archived: Notification[];
  unread: number;
  now: string;
  isUnread: (id: string) => boolean;
  isArchived: (id: string) => boolean;
  read: (id: string) => void;
  readAll: () => void;
  archive: (id: string) => void;
  unarchive: (id: string) => void;
  archiveRead: () => void;
};

const NotificationsContext = createContext<Notifications | undefined>(
  undefined
);

type NotificationsProviderProps = {
  notifications: Notification[];
  // What had been done with them when the page was drawn, so the browser starts from the same
  initialState: NotificationState;
  now: string;
  children: ReactNode;
};

export function NotificationsProvider({
  notifications,
  initialState,
  now,
  children,
}: NotificationsProviderProps) {
  const state = useNotificationState(initialState);

  const read = useCallback(
    (id: string) => saveNotificationState(markRead(state, id)),
    [state]
  );
  const readAll = useCallback(
    () => saveNotificationState(markAllRead(notifications, state)),
    [notifications, state]
  );
  const archiveOne = useCallback(
    (id: string) => saveNotificationState(archiveNotification(state, id)),
    [state]
  );
  const unarchiveOne = useCallback(
    (id: string) => saveNotificationState(restoreOne(state, id)),
    [state]
  );
  const archiveAllRead = useCallback(
    () => saveNotificationState(archiveReadItems(notifications, state)),
    [notifications, state]
  );

  const value = useMemo<Notifications>(
    () => ({
      inbox: listInbox(notifications, state),
      archived: listArchived(notifications, state),
      unread: countUnread(notifications, state),
      now,
      isUnread: id => isUnread(id, state),
      isArchived: id => isArchived(id, state),
      read,
      readAll,
      archive: archiveOne,
      unarchive: unarchiveOne,
      archiveRead: archiveAllRead,
    }),
    [
      notifications,
      state,
      now,
      read,
      readAll,
      archiveOne,
      unarchiveOne,
      archiveAllRead,
    ]
  );

  return <NotificationsContext value={value}>{children}</NotificationsContext>;
}

export function useNotifications() {
  const context = useContext(NotificationsContext);
  if (!context)
    throw new Error(
      "Notifications are only there inside a NotificationsProvider"
    );

  return context;
}
