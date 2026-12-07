import { describe, expect, it } from "vitest";

import {
  archiveNotification,
  listArchived,
  archiveReadItems,
  listInbox,
  markAllRead,
  markRead,
  NO_NOTIFICATION_STATE,
  toNotifications,
  type NotificationState,
  parseNotificationState,
  serializeNotificationState,
  restoreOne,
  countUnread,
} from "@/lib/notifications/notifications";
import type { Activity } from "@/types/activity";

const event = (id: string, kind: Activity["kind"]): Activity => ({
  id,
  portfolioId: "p",
  kind,
  title: id,
  detail: "",
  at: "2026-11-20T08:12:00",
});

const items = toNotifications([
  event("a", "alert"),
  event("b", "gap"),
  event("c", "alert"),
  event("t", "bought"),
]);

describe("notifications", () => {
  it("are the alerts and the gaps, and nothing else the agent did", () => {
    expect(items.map(({ id }) => id)).toEqual(["a", "b", "c"]);
  });

  it("count what has not been read, in the inbox", () => {
    expect(countUnread(items, NO_NOTIFICATION_STATE)).toBe(3);
    expect(countUnread(items, { read: ["a"], archived: [] })).toBe(2);
    expect(countUnread(items, { read: [], archived: ["b"] })).toBe(2);
  });

  it("are read one at a time, once", () => {
    const state = markRead(NO_NOTIFICATION_STATE, "a");
    expect(state.read).toEqual(["a"]);
    expect(markRead(state, "a")).toBe(state);
  });

  it("are all read at once, the inbox's only", () => {
    const state = markAllRead(items, { read: [], archived: ["b"] });
    expect(state.read.toSorted()).toEqual(["a", "c"]);
    expect(countUnread(items, state)).toBe(0);
  });

  it("put away the ones read, and keep the ones not", () => {
    const state = archiveReadItems(items, { read: ["a", "b"], archived: [] });
    expect(state.archived.toSorted()).toEqual(["a", "b"]);
    expect(listInbox(items, state).map(({ id }) => id)).toEqual(["c"]);
    expect(listArchived(items, state).map(({ id }) => id)).toEqual(["a", "b"]);
  });

  it("are put away one at a time, read, and not twice", () => {
    const state = archiveNotification(NO_NOTIFICATION_STATE, "a");
    expect(state).toEqual({ read: ["a"], archived: ["a"] });
    expect(archiveNotification(state, "a")).toEqual(state);
    expect(countUnread(items, state)).toBe(2);
  });

  it("come back from being put away, as read as they were", () => {
    const away = archiveNotification(NO_NOTIFICATION_STATE, "a");
    const back = restoreOne(away, "a");
    expect(back).toEqual({ read: ["a"], archived: [] });
    expect(listInbox(items, back).map(({ id }) => id)).toEqual(["a", "b", "c"]);
    expect(restoreOne(back, "a")).toBe(back);
  });

  it("don't put away the same one twice", () => {
    const once = archiveReadItems(items, { read: ["a"], archived: [] });
    expect(archiveReadItems(items, once).archived).toEqual(["a"]);
  });

  it("are read back from what was kept, and nothing is made of anything else", () => {
    const kept: NotificationState = { read: ["a"], archived: ["b"] };
    expect(parseNotificationState(JSON.stringify(kept))).toEqual(kept);
    for (const bad of [
      null,
      "",
      "not json",
      "null",
      '{"read":"a","archived":[1,"b"]}',
    ]) {
      expect(parseNotificationState(bad).read).toEqual([]);
    }
    expect(
      parseNotificationState('{"read":"a","archived":[1,"b"]}').archived
    ).toEqual(["b"]);
    expect(parseNotificationState(serializeNotificationState(kept))).toEqual(
      kept
    );
    expect(parseNotificationState("%E0%A4%A")).toEqual(NO_NOTIFICATION_STATE);
  });
});
