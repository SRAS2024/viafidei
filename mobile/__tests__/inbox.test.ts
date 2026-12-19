/**
 * Stream D (1.2): the pure parts of My Content's Praying, the reminder sessions (Complete) and the
 * notifications inbox: where a tapped reminder opens, which reminder times passed, what is
 * listed (once each), and what Complete records.
 */
import {
  cleanCompletions,
  COMPLETIONS_KEEP_DAYS,
  isDone,
  READINGS_SESSION,
  useCompletions,
} from "@/inbox/completions";
import {
  checkInbox,
  entryForFired,
  entryFromNotification,
  firedBetween,
  inboxId,
  recordNotifications,
  type NotificationLike,
} from "@/inbox/feed";
import {
  inboxHref,
  notificationRoute,
  openInboxEntry,
  parseRequestId,
  sessionHref,
  sessionHrefFor,
} from "@/inbox/open";
import { belongsTo, completeSession, undoSession } from "@/inbox/session";
import { INBOX_LONG, useInbox, type InboxEntry } from "@/inbox/store";
import { stillToPray } from "@/inbox/visible";
import { favoriteGroup, lineRepeatsTitle } from "@/mycontent/kinds";
import { prayedKindOf, prayingList } from "@/mycontent/praying";
import {
  addDays,
  at,
  CHAPLET_PATH,
  MY_CONTENT_PATH,
  occursOn,
  planSchedule,
  READINGS_PATH,
  ROSARY_PATH,
  type Reminder,
} from "@/reminders/model";
import { notificationData } from "@/reminders/scheduler";
import { dayState } from "@/reminders/today";
import { todayHere } from "@/reminders/useToday";
import { deviceTimeZone } from "@/screens/time";
import { cleanReminders, useReminders } from "@/store/reminders";

jest.mock("expo-notifications", () => ({
  useLastNotificationResponse: () => null,
  clearLastNotificationResponse: () => undefined,
  setNotificationHandler: () => undefined,
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  dismissAllNotificationsAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => "id"),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  getPresentedNotificationsAsync: jest.fn(async () => []),
  dismissNotificationAsync: jest.fn(async () => undefined),
  addNotificationReceivedListener: jest.fn(),
  SchedulableTriggerInputTypes: { DAILY: "daily", WEEKLY: "weekly", DATE: "date" },
  AndroidImportance: { MIN: 3, LOW: 4, DEFAULT: 5, HIGH: 6 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const N = require("expo-notifications") as {
  getPermissionsAsync: jest.Mock;
  getPresentedNotificationsAsync: jest.Mock;
  dismissNotificationAsync: jest.Mock;
};

const TZ = "America/Chicago";
const base = (over: Partial<Reminder>): Reminder => ({
  id: "a",
  kind: "rosary",
  enabled: true,
  hour: 8,
  minute: 0,
  repeat: { kind: "daily" },
  ...over,
});
const OFF = { enabled: false, days: [] };
const flush = () => new Promise((r) => setTimeout(r, 0));

type Hydrating = {
  persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
};
const ready = (s: Hydrating) =>
  s.persist.hasHydrated()
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        const off = s.persist.onFinishHydration(() => {
          off();
          resolve();
        });
      });

beforeAll(async () => {
  await Promise.all([ready(useInbox), ready(useReminders), ready(useCompletions)]);
});
beforeEach(() => {
  useInbox.setState({ entries: [], checkedAt: null });
  useCompletions.setState({ items: [] });
  useReminders.setState({
    items: [],
    readings: { enabled: false, days: [], church: null, unavailable: false },
  });
  N.getPermissionsAsync.mockResolvedValue({ granted: true });
  N.getPresentedNotificationsAsync.mockResolvedValue([]);
  N.dismissNotificationAsync.mockClear();
});

describe("where a reminder opens (C2: in My Content, as a session)", () => {
  it("reads the scheduler's request ids, and nothing else", () => {
    expect(parseRequestId("r:rem-1")).toEqual({ reminderId: "rem-1" });
    expect(parseRequestId("r:rem-1:2026-12-06")).toEqual({ reminderId: "rem-1" });
    expect(parseRequestId("readings:2026-12-06")).toEqual({ readings: true, date: "2026-12-06" });
    for (const bad of ["", "r:", "rem-1", "r:../x", "r:a:6 Dec", "readings:today", "x:1"]) {
      expect(parseRequestId(bad)).toBeNull();
    }
  });

  it("the notification names its reminder, so the tap opens its prayer in My Content", () => {
    const prayer = base({
      id: "rem-1",
      kind: "prayer",
      prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
    });
    const req = planSchedule([prayer], OFF, new Date(2026, 11, 6, 7, 0))[0]!;
    const data = notificationData(req);
    expect(data).toMatchObject({ url: "/prayers/hail-mary", kind: "prayer", reminderId: "rem-1" });
    expect(notificationRoute(data, req.id, "Hail Mary")).toBe(
      "/(tabs)/(content)/prayers/hail-mary?title=Hail%20Mary&session=rem-1",
    );
    // One scheduled by 1.1 carried only its page: the request id names the reminder.
    expect(notificationRoute({ url: ROSARY_PATH }, "r:rem-2")).toBe(
      `/(tabs)/(content)${ROSARY_PATH}?session=rem-2`,
    );
    expect(notificationRoute({ url: CHAPLET_PATH }, "r:rem-3:2026-12-13")).toBe(
      `/(tabs)/(content)${CHAPLET_PATH}?session=rem-3`,
    );
    // The readings open on the calendar as the session "readings".
    expect(notificationRoute({ url: "/" }, "readings:2026-12-06")).toBe(
      "/(tabs)/(content)/calendar?session=readings&part=readings",
    );
    // A moment of prayer has no page: My Content itself (1.1 sent "/").
    expect(notificationRoute({ url: "/" }, "r:rem-4")).toBe(MY_CONTENT_PATH);
    expect(notificationRoute({ url: MY_CONTENT_PATH, reminderId: "rem-4" }, "x")).toBe(
      MY_CONTENT_PATH,
    );
    // Another app's page, or nothing of ours: never followed as a session.
    expect(notificationRoute({ url: "https://example.org/x" }, "r:rem-5")).toBe(MY_CONTENT_PATH);
    expect(notificationRoute({ url: "/saints/saint-agnes" }, "push-1")).toBeNull();
  });

  it("a session address keeps My Content's own path and refuses a bad id", () => {
    expect(sessionHref("/prayers/hail-mary?x=1", "rem-1")).toBe(
      "/(tabs)/(content)/prayers/hail-mary?session=rem-1",
    );
    expect(sessionHref("/prayers/hail-mary", "../evil")).toBe(MY_CONTENT_PATH);
    expect(sessionHref(MY_CONTENT_PATH, "rem-1")).toBe(MY_CONTENT_PATH);
    // A page the Saved tab does not have opens as itself, in its own tab (1.4).
    expect(sessionHref("/profile/goals/g1", "rem-1")).toBe("/(tabs)/(profile)/profile/goals/g1");
    expect(sessionHref("/profile/settings", "rem-1", "Settings")).toBe(
      "/(tabs)/(profile)/profile/settings",
    );
    expect(sessionHrefFor(base({ id: "g", kind: "general" }))).toBeNull();
    expect(sessionHrefFor(base({ id: "r1" }))).toBe(`/(tabs)/(content)${ROSARY_PATH}?session=r1`);
  });

  it("a novena or a devotion prayed each day opens its own page, named, as its session (1.2)", () => {
    const novena = base({
      id: "rem-9",
      kind: "prayer",
      prayer: { type: "novena", slug: "divine-mercy-novena", title: "Divine Mercy Novena" },
    });
    const req = planSchedule([novena], OFF, new Date(2026, 11, 6, 7, 0))[0]!;
    const data = notificationData(req);
    expect(data).toMatchObject({
      url: "/novenas/divine-mercy-novena",
      kind: "prayer",
      reminderId: "rem-9",
    });
    const href =
      "/(tabs)/(content)/novenas/divine-mercy-novena?title=Divine%20Mercy%20Novena&session=rem-9";
    expect(notificationRoute(data, req.id, "Divine Mercy Novena")).toBe(href);
    expect(sessionHrefFor(novena)).toBe(href);
    expect(
      inboxHref({
        id: "r:rem-9@2026-12-06",
        reminderId: "rem-9",
        kind: "prayer",
        title: "Divine Mercy Novena",
        url: "/novenas/divine-mercy-novena",
        firedAt: "2026-12-06T14:00:00.000Z",
      }),
    ).toBe(href);
    const devotion = base({
      id: "rem-8",
      kind: "prayer",
      prayer: { type: "devotion", slug: "first-saturdays", title: "First Saturdays" },
    });
    expect(sessionHrefFor(devotion)).toBe(
      "/(tabs)/(content)/devotions/first-saturdays?title=First%20Saturdays&session=rem-8",
    );
    // My Content's card says what it is (a novena, a devotion); a prayer needs no such line.
    expect(prayedKindOf(novena)).toBe("novena");
    expect(prayedKindOf(devotion)).toBe("devotion");
    expect(
      prayedKindOf(base({ kind: "prayer", prayer: { type: "prayer", slug: "x", title: "X" } })),
    ).toBeNull();
    expect(prayedKindOf(base({}))).toBeNull();
    expect(prayedKindOf(undefined)).toBeNull();
  });

  it("an inbox entry opens as its notification does", () => {
    const entry: InboxEntry = {
      id: "r:rem-1@2026-12-06",
      reminderId: "rem-1",
      kind: "prayer",
      title: "Hail Mary",
      url: "/prayers/hail-mary",
      firedAt: "2026-12-06T14:00:00.000Z",
    };
    expect(inboxHref(entry)).toBe(
      "/(tabs)/(content)/prayers/hail-mary?title=Hail%20Mary&session=rem-1",
    );
    expect(inboxHref({ ...entry, kind: "readings", reminderId: undefined })).toBe(
      "/(tabs)/(content)/calendar?session=readings&part=readings",
    );
    expect(inboxHref({ ...entry, reminderId: undefined, url: "/saints/saint-agnes" })).toBe(
      "/saints/saint-agnes",
    );
    // No page of its own: nothing to open (never a second main page, F41).
    expect(inboxHref({ ...entry, reminderId: undefined, url: "" })).toBeNull();
    expect(inboxHref({ ...entry, reminderId: undefined, url: "https://example.com/x" })).toBeNull();
    const nav = { push: jest.fn() };
    expect(openInboxEntry(nav, { ...entry, reminderId: undefined, url: "" })).toBe(false);
    expect(nav.push).not.toHaveBeenCalled();
    expect(openInboxEntry(nav, entry)).toBe(true);
    expect(nav.push).toHaveBeenCalledWith(
      "/(tabs)/(content)/prayers/hail-mary?title=Hail%20Mary&session=rem-1",
      { withAnchor: true },
    );
  });
});

describe("which reminder times passed while the app was closed", () => {
  const from = at("2026-12-04", 9, 0, TZ).getTime();
  const to = at("2026-12-06", 9, 0, TZ).getTime();

  it("lists each time once, newest first, with the scheduler's request id", () => {
    const fired = firedBetween([base({})], OFF, from, to, TZ);
    expect(fired.map((f) => [f.requestId, f.date])).toEqual([
      ["r:a", "2026-12-06"],
      ["r:a", "2026-12-05"],
    ]);
    expect(fired[0]).toMatchObject({ reminderId: "a", kind: "rosary", url: ROSARY_PATH });
    expect(fired[0]!.at).toBe(at("2026-12-06", 8, 0, TZ).getTime());
    // From is not included, to is.
    const eight = at("2026-12-05", 8, 0, TZ).getTime();
    expect(firedBetween([base({})], OFF, eight, eight + 86_400_000, TZ)).toHaveLength(1);
    expect(firedBetween([base({})], OFF, to, from, TZ)).toEqual([]);
  });

  it("only reminders that notify: off, or kept without a notification, fire nothing", () => {
    expect(firedBetween([base({ enabled: false })], OFF, from, to, TZ)).toEqual([]);
    expect(firedBetween([base({ notify: false })], OFF, from, to, TZ)).toEqual([]);
  });

  it("weekly on its day; every two weeks with its dated id", () => {
    const s = at("2026-11-28", 0, 0, TZ).getTime();
    const e = at("2026-12-21", 0, 0, TZ).getTime();
    const weekly = base({ id: "w", repeat: { kind: "weekly", weekday: 0 } });
    expect(firedBetween([weekly], OFF, s, e, TZ).map((f) => f.date)).toEqual([
      "2026-12-20",
      "2026-12-13",
      "2026-12-06",
      "2026-11-29",
    ]);
    const biweekly = base({
      id: "b",
      repeat: { kind: "biweekly", weekday: 0, anchor: "2026-11-29" },
    });
    expect(firedBetween([biweekly], OFF, s, e, TZ).map((f) => f.requestId)).toEqual([
      "r:b:2026-12-13",
      "r:b:2026-11-29",
    ]);
  });

  it("the readings at 8:00, unless kept without a notification or the Church has none", () => {
    const on = { enabled: true, days: [] };
    const fired = firedBetween([], on, from, to, TZ);
    expect(fired.map((f) => [f.requestId, f.kind, f.url])).toEqual([
      ["readings:2026-12-06", "readings", READINGS_PATH],
      ["readings:2026-12-05", "readings", READINGS_PATH],
    ]);
    expect(firedBetween([], { ...on, unavailable: true }, from, to, TZ)).toEqual([]);
    expect(firedBetween([], { ...on, notify: false }, from, to, TZ)).toEqual([]);
  });

  it("however many there are, and never more than 40 days are walked", () => {
    const many = Array.from({ length: 80 }, (_, i) => base({ id: `c${i}`, hour: i % 24 }));
    expect(firedBetween(many, OFF, from, to, TZ)).toHaveLength(160);
    const long = firedBetween([base({})], OFF, at("2026-09-01", 0, 0, TZ).getTime(), to, TZ);
    expect(long).toHaveLength(40);
    expect(long[0]!.date).toBe("2026-12-06");
  });

  it("an entry per request and day, in the notification's words", () => {
    const [f] = firedBetween([base({})], OFF, from, to, TZ);
    const e = entryForFired(f!, { title: "The Rosary", body: "Time to pray." });
    expect(e).toEqual({
      id: inboxId("r:a", "2026-12-06"),
      reminderId: "a",
      kind: "rosary",
      title: "The Rosary",
      body: "Time to pray.",
      url: ROSARY_PATH,
      firedAt: new Date(at("2026-12-06", 8, 0, TZ)).toISOString(),
    });
    expect(e.id).toBe("r:a@2026-12-06");
  });
});

describe("notifications the system showed", () => {
  const shown = (
    over: Partial<NotificationLike["request"]> = {},
    date = 1_796_565_600,
  ): NotificationLike => ({
    date,
    request: {
      identifier: "r:rem-1",
      content: {
        title: "Hail Mary",
        body: "Time to pray.",
        data: { url: "/prayers/hail-mary", kind: "prayer", reminderId: "rem-1" },
      },
      ...over,
    },
  });

  it("are read as entries (a date in seconds too); not ours: nothing", () => {
    const e = entryFromNotification(shown(), TZ)!;
    expect(e).toMatchObject({
      reminderId: "rem-1",
      kind: "prayer",
      title: "Hail Mary",
      body: "Time to pray.",
      url: "/prayers/hail-mary",
    });
    expect(e.firedAt).toBe(new Date(1_796_565_600_000).toISOString());
    expect(e.id).toMatch(/^r:rem-1@\d{4}-\d{2}-\d{2}$/);
    expect(entryFromNotification(shown({ identifier: "push-1" }), TZ)).toBeNull();
    // 1.1's: the page only; its kind from the reminder.
    const old = entryFromNotification(
      shown({ identifier: "r:rem-2", content: { title: "x", data: { url: "/" } } }),
      TZ,
      () => "general",
    )!;
    expect(old).toMatchObject({ kind: "general", url: MY_CONTENT_PATH, reminderId: "rem-2" });
    const readings = entryFromNotification(
      shown({ identifier: "readings:2026-12-06", content: { title: "Readings", data: {} } }),
      TZ,
    )!;
    expect(readings).toMatchObject({ kind: "readings", url: READINGS_PATH });
    expect(readings.reminderId).toBeUndefined();
  });

  it("are listed once however often they are seen; a tapped one is read", () => {
    recordNotifications([shown(), shown()]);
    recordNotifications([shown()]);
    expect(useInbox.getState().entries).toHaveLength(1);
    expect(useInbox.getState().entries[0]!.readAt).toBeUndefined();
    recordNotifications([shown({ identifier: "r:rem-2" })], { read: true });
    expect(useInbox.getState().entries).toHaveLength(2);
    expect(useInbox.getState().entries.find((e) => e.reminderId === "rem-2")?.readAt).toBeTruthy();
    // Not one of ours, or malformed: nothing, and no throw.
    recordNotifications([shown({ identifier: "push-1" }), {} as NotificationLike]);
    expect(useInbox.getState().entries).toHaveLength(2);
  });

  it("the bell lists every one of the last seven days, and older ones while it is not long", () => {
    const day = 86_400_000;
    const entryAt = (id: string, ago: number): InboxEntry => ({
      id,
      kind: "general",
      title: "t",
      url: MY_CONTENT_PATH,
      firedAt: new Date(Date.now() - ago).toISOString(),
    });
    const old = Array.from({ length: INBOX_LONG + 20 }, (_, i) =>
      entryAt(`old${i}`, (8 + i) * day),
    );
    useInbox.getState().add(...old);
    const ids = () => useInbox.getState().entries.map((e) => e.id);
    expect(ids()).toEqual(old.slice(0, INBOX_LONG).map((e) => e.id));
    // Fifty prayers a day for a week: all of them, newest first, and nothing older.
    const week = Array.from({ length: 350 }, (_, i) => entryAt(`new${i}`, i * 1_700_000));
    useInbox.getState().add(...[...week].reverse());
    expect(ids()).toEqual(week.map((e) => e.id));
  });
});

describe("the look on launch and on each return (checkInbox)", () => {
  const tz = deviceTimeZone();
  const now = at("2026-12-06", 9, 0, tz).getTime();

  it("the first look lists only what Notification Center shows, then starts from now", async () => {
    useReminders.setState({ items: [base({})] });
    N.getPresentedNotificationsAsync.mockResolvedValueOnce([
      {
        date: now - 3_600_000,
        request: { identifier: "r:a", content: { title: "The Rosary", data: { kind: "rosary" } } },
      },
    ]);
    await checkInbox(() => now);
    expect(useInbox.getState().entries.map((e) => e.id)).toEqual(["r:a@2026-12-06"]);
    expect(useInbox.getState().checkedAt).toBe(new Date(now).toISOString());
  });

  it("then each reminder time passed since the last look, once, however often it looks", async () => {
    useReminders.setState({ items: [base({}), base({ id: "off", notify: false })] });
    useInbox.setState({ checkedAt: new Date(now - 2 * 86_400_000).toISOString() });
    await checkInbox(() => now);
    expect(useInbox.getState().entries.map((e) => e.id)).toEqual([
      "r:a@2026-12-06",
      "r:a@2026-12-05",
    ]);
    expect(useInbox.getState().entries[0]).toMatchObject({ title: "The Rosary", kind: "rosary" });
    // Shown in Notification Center too, a day later, and looked at again: still two.
    N.getPresentedNotificationsAsync.mockResolvedValueOnce([
      {
        date: at("2026-12-06", 8, 0, tz).getTime(),
        request: { identifier: "r:a", content: { title: "The Rosary", data: {} } },
      },
    ]);
    useInbox.setState({ checkedAt: new Date(now - 2 * 86_400_000).toISOString() });
    await checkInbox(() => now + 60_000);
    expect(useInbox.getState().entries).toHaveLength(2);
    expect(useInbox.getState().checkedAt).toBe(new Date(now + 60_000).toISOString());
  });

  it("a week at most, and nothing while notifications are not allowed", async () => {
    useReminders.setState({ items: [base({})] });
    useInbox.setState({ checkedAt: new Date(now - 30 * 86_400_000).toISOString() });
    await checkInbox(() => now);
    expect(useInbox.getState().entries).toHaveLength(7);
    useInbox.setState({ entries: [], checkedAt: new Date(now - 2 * 86_400_000).toISOString() });
    N.getPermissionsAsync.mockResolvedValue({ granted: false });
    await checkInbox(() => now);
    expect(useInbox.getState().entries).toEqual([]);
  });
});

describe("Complete (the session's button, and My Content's)", () => {
  const tz = deviceTimeZone();
  const nine = new Date(at("2026-12-06", 9, 0, tz));

  it("marks the prayer prayed today once: its entries leave the bell and its notifications go", async () => {
    const entry = (id: string, reminderId?: string): InboxEntry => ({
      id,
      ...(reminderId ? { reminderId } : null),
      kind: "prayer",
      title: "t",
      url: "/prayers/hail-mary",
      firedAt: "2026-12-06T14:00:00.000Z",
    });
    const entries = [
      entry("r:rem-1@2026-12-06", "rem-1"),
      entry("r:rem-1:2026-12-06@2026-12-06", "rem-1"),
      entry("r:rem-10@2026-12-06", "rem-10"),
    ];
    // Both reminders are in Saved (1.5 round 4: one removed lets its notifications go).
    useReminders.setState({ items: [base({ id: "rem-1" }), base({ id: "rem-10" })] });
    useInbox.setState({ entries });
    N.getPresentedNotificationsAsync.mockResolvedValueOnce([
      { request: { identifier: "r:rem-1" } },
      { request: { identifier: "r:rem-10" } },
    ]);
    expect(completeSession("rem-1", nine)).toBe(true);
    expect(isDone(useCompletions.getState().items, "rem-1", todayHere(nine))).toBe(true);
    // 1.5: kept as they were (unread), but no longer the bell's: only rem-10 is still to pray.
    expect(useInbox.getState().entries).toEqual(entries);
    const bell = () =>
      stillToPray(useInbox.getState().entries, useCompletions.getState().items).map((e) => e.id);
    expect(bell()).toEqual(["r:rem-10@2026-12-06"]);
    await flush();
    expect(N.dismissNotificationAsync.mock.calls).toEqual([["r:rem-1"]]);
    // A second press changes nothing (the button then offers Mark as not prayed).
    expect(completeSession("rem-1", nine)).toBe(false);
    expect(useCompletions.getState().items).toHaveLength(1);
    // Mark as not prayed: they are in the bell again, exactly as they were, unread.
    undoSession("rem-1", nine);
    expect(isDone(useCompletions.getState().items, "rem-1", todayHere(nine))).toBe(false);
    expect(bell()).toEqual(entries.map((e) => e.id));
    expect(useInbox.getState().entries.every((e) => !e.readAt)).toBe(true);
    expect(completeSession("../x", nine)).toBe(false);
  });

  it("knows which notifications are the session's", () => {
    expect(belongsTo("r:rem-1", "rem-1")).toBe(true);
    expect(belongsTo("r:rem-1:2026-12-06@2026-12-06", "rem-1")).toBe(true);
    expect(belongsTo("r:rem-10", "rem-1")).toBe(false);
    expect(belongsTo("readings:2026-12-06@2026-12-06", READINGS_SESSION)).toBe(true);
    expect(belongsTo("push-1", "rem-1")).toBe(false);
  });

  it("completions keep well-formed marks, one per prayer and day, for two months", () => {
    const today = "2026-12-06";
    const old = addDays(today, -COMPLETIONS_KEEP_DAYS - 1);
    const kept = cleanCompletions(
      {
        items: [
          { id: "rem-1", date: today, at: "2026-12-06T15:00:00.000Z" },
          { id: "rem-1", date: today, at: "2026-12-06T16:00:00.000Z" },
          { id: "readings", date: "2026-12-05", at: "2026-12-05T15:00:00.000Z" },
          { id: "rem-2", date: old, at: `${old}T15:00:00.000Z` },
          { id: "../x", date: today, at: "2026-12-06T15:00:00.000Z" },
          { id: "rem-3", date: "6 Dec", at: "2026-12-06T15:00:00.000Z" },
          null,
          "x",
        ],
      },
      today,
    );
    expect(kept.map((c) => [c.id, c.date])).toEqual([
      ["rem-1", today],
      ["readings", "2026-12-05"],
    ]);
    // Fifty prayers a day for all that time: every mark.
    const many = Array.from({ length: COMPLETIONS_KEEP_DAYS * 50 }, (_, i) => {
      const date = addDays(today, -(i % COMPLETIONS_KEEP_DAYS));
      return { id: `rem-${i}`, date, at: `${date}T15:00:00.000Z` };
    });
    expect(cleanCompletions({ items: many }, today)).toHaveLength(many.length);
    expect(cleanCompletions(null)).toEqual([]);
    expect(cleanCompletions({ items: "x" })).toEqual([]);
    useCompletions.getState().complete("rem-1", today);
    useCompletions.getState().complete("rem-1", today);
    useCompletions.getState().complete("rem-2", today);
    expect(useCompletions.getState().items).toHaveLength(2);
    useCompletions.getState().forget("rem-1");
    expect(useCompletions.getState().items.map((c) => c.id)).toEqual(["rem-2"]);
  });
});

describe("Praying (My Content)", () => {
  it("the readings' line counts the days still to come, never those behind", () => {
    const days = ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"].map((date) => ({
      date,
      celebration: null,
    }));
    const note = (today: string) =>
      prayingList([], { enabled: true, days }, today)[0]!.readingsNote ?? null;
    expect(note("2026-12-05")).toEqual({ kind: "saved", days: 3 });
    expect(note("2026-12-08")).toBeNull();
  });

  it("today's state: prayed, due today, or the next day it comes round", () => {
    const sunday = "2026-12-06";
    expect(dayState(base({}), true, sunday)).toEqual({ kind: "done" });
    expect(dayState(base({ hour: 20, minute: 30 }), false, sunday)).toEqual({
      kind: "due",
      hour: 20,
      minute: 30,
    });
    expect(dayState(base({ repeat: { kind: "weekly", weekday: 3 } }), false, sunday)).toEqual({
      kind: "later",
      date: "2026-12-09",
    });
    const fortnight = { kind: "biweekly", weekday: 0, anchor: "2026-11-29" } as const;
    expect(occursOn(fortnight, sunday)).toBe(false);
    expect(dayState(base({ repeat: fortnight }), false, sunday)).toEqual({
      kind: "later",
      date: "2026-12-13",
    });
  });

  it("lists the prayers in the order of the day, the readings among them", () => {
    const list = prayingList(
      [
        base({ id: "late", hour: 21 }),
        base({ id: "kept", hour: 7, notify: false }),
        base({ id: "hour-vespers", kind: "hour", hourKey: "evening", enabled: false }),
        base({ id: "early", hour: 7 }),
      ],
      { enabled: true, notify: false, days: [] },
      "2026-12-06",
    );
    expect(list.map((p) => [p.id, p.notify])).toEqual([
      ["kept", false],
      ["early", true],
      [READINGS_SESSION, false],
      ["late", true],
    ]);
    expect(list.find((p) => p.id === READINGS_SESSION)).toMatchObject({
      edit: null,
      href: "/(tabs)/(content)/calendar?session=readings&part=readings",
    });
    expect(list[0]!.edit).toBe("/reminders/edit?id=kept");
  });

  it("a reminder turned off stays in Praying; Remove takes it out (an Hour is only switched off)", () => {
    useReminders.setState({
      items: [base({ id: "r1" }), base({ id: "hour-morning", kind: "hour", hourKey: "morning" })],
    });
    const st = () => useReminders.getState();
    st().setNotify("r1", false);
    expect(st().items.find((r) => r.id === "r1")).toMatchObject({ enabled: true, notify: false });
    expect(planSchedule(st().items, OFF, new Date(2026, 11, 6, 7)).map((q) => q.id)).toEqual([
      "r:hour-morning",
    ]);
    st().setNotify("r1", true);
    expect(st().items.find((r) => r.id === "r1")!.notify).toBeUndefined();
    st().stopPraying("r1");
    st().stopPraying("hour-morning");
    expect(st().items.map((r) => [r.id, r.enabled])).toEqual([["hour-morning", false]]);
    // Kept as stored: `notify` only when it is off.
    expect(
      cleanReminders({
        items: [base({ notify: false }), { ...base({ id: "b" }), notify: true }],
      }).filter((r) => r.kind !== "hour"),
    ).toEqual([base({ notify: false }), base({ id: "b" })]);
  });

  it("favorites are grouped as the website's filters, and a kind that repeats the name is left off", () => {
    expect(favoriteGroup("marian-title").key).toBe("APPARITION");
    expect(favoriteGroup("history-event").key).toBe("HISTORY");
    expect(favoriteGroup("unknown").key).toBe("PRAYER");
    expect(lineRepeatsTitle("Saint Agnes", "Saint")).toBe(true);
    expect(lineRepeatsTitle("Sacraments of Initiation", "Sacrament")).toBe(true);
    expect(lineRepeatsTitle("Hail Mary", "Prayer")).toBe(false);
  });
});
