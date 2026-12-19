/**
 * 1.5 (decisions, Notifications): a notification whose prayer has been prayed has done its work.
 * Prayed by Complete, or by Pray along prayed to its end, its entries leave the bell's list and
 * its red dot, "Mark as not prayed" brings them back as they were, a notice for several prayers
 * goes once all of them are prayed, Notification Center is cleared at launch and on each return,
 * and a reminder that comes after its prayer was prayed that day is not shown, while whatever
 * fails there shows it. 1.5 review (INBOX-1): Pray along marks only the latest of the prayer's
 * reminders whose time has come today and is still to pray, never one still to come, so a later
 * reminder the same day (the Angelus at noon, the Chaplet at 3 PM) still comes and shows.
 */
import fs from "node:fs";
import path from "node:path";

import { act, renderHook } from "@testing-library/react-native";
import type { NotificationBehavior } from "expo-notifications";

import { targetKey, usePlayer } from "@/audio";
import { useNowPrayingStore } from "@/audio/nowPraying";
import { isDone, READINGS_SESSION, useCompletions, type Completion } from "@/inbox/completions";
import { checkInbox } from "@/inbox/feed";
import {
  noteSessionInFront,
  occurrencePrayedAlong,
  plainPage,
  sessionPrayedAlong,
  startPrayedAlong,
  watchPrayedAlong,
} from "@/inbox/prayedAlong";
import { clearPrayed, completeSession, markPrayedAlong, undoSession } from "@/inbox/session";
import { useInbox, type InboxEntry } from "@/inbox/store";
import {
  deliveredAt,
  entryDay,
  noticeParts,
  noticePrayed,
  notificationBehavior,
  prayedFor,
  sessionOf,
  sessionOfRequest,
  stillToPray,
  useBellEntries,
  useUnreadToPray,
} from "@/inbox/visible";
import { at, CHAPLET_PATH, ROSARY_PATH, type Reminder } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { useReminders } from "@/store/reminders";
import { recordCompleted } from "@/streak/record";
import { phoneHome, phoneIn } from "./support/zone";

// The streak's own record is tested in streak-signals.test.ts: here, only whether it is told.
jest.mock("@/streak/record", () => ({
  ...jest.requireActual("@/streak/record"),
  recordCompleted: jest.fn(),
  takeBackCompleted: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const N = require("expo-notifications") as {
  getPresentedNotificationsAsync: jest.Mock;
  dismissNotificationAsync: jest.Mock;
};

const TZ = "America/Chicago";
const DAY = "2026-12-06";
const time = (h: number, m = 0, day = DAY) => at(day, h, m, TZ);
const iso = (h: number, m = 0, day = DAY) => time(h, m, day).toISOString();
const mark = (id: string, h: number, m = 0, day = DAY): Completion => ({
  id,
  date: day,
  at: iso(h, m, day),
});
const entry = (id: string, firedAt: string, over: Partial<InboxEntry> = {}): InboxEntry => ({
  id,
  kind: "prayer",
  title: "t",
  url: "/prayers/hail-mary",
  firedAt,
  ...over,
});
const reminder = (over: Partial<Reminder> & Pick<Reminder, "id">): Reminder => ({
  kind: "rosary",
  enabled: true,
  hour: 7,
  minute: 0,
  repeat: { kind: "daily" },
  ...over,
});
const HAIL_MARY = { type: "prayer", slug: "hail-mary", title: "Hail Mary" };
const flush = () => new Promise((r) => setTimeout(r, 0));
const notice = (identifier: string, date?: number, data?: object) => ({
  ...(date === undefined ? null : { date }),
  request: { identifier, content: { title: "t", data: data ?? {} } },
});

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
  phoneIn(TZ);
  useInbox.setState({ entries: [], checkedAt: null });
  useCompletions.setState({ items: [] });
  useReminders.setState({
    items: [],
    readings: { enabled: false, days: [], church: null, unavailable: false },
  });
  useNowPrayingStore.setState({ onScreen: {}, origin: null });
  N.getPresentedNotificationsAsync.mockReset().mockResolvedValue([]);
  N.dismissNotificationAsync.mockReset().mockResolvedValue(undefined);
  jest.mocked(recordCompleted).mockClear();
});
afterEach(() => {
  phoneHome();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("which prayer a notification is for", () => {
  it("a reminder's, or the readings'; any other notice is nobody's", () => {
    expect(sessionOfRequest("r:rem-1")).toBe("rem-1");
    expect(sessionOfRequest("r:rem-1:2026-12-06")).toBe("rem-1");
    expect(sessionOfRequest("readings:2026-12-06")).toBe(READINGS_SESSION);
    for (const other of ["several:480:abc", "x:1", "", "r:../x"]) {
      expect(sessionOfRequest(other)).toBeNull();
    }
    expect(sessionOf(entry("r:rem-1@2026-12-06", iso(8), { reminderId: "rem-1" }))).toBe("rem-1");
    // The readings' entry has no reminder: its request says whose it is.
    expect(sessionOf(entry("readings:2026-12-06@2026-12-06", iso(8)))).toBe(READINGS_SESSION);
    // A reminder id the app would not write is read from the request instead.
    expect(sessionOf(entry("r:b@2026-12-06", iso(8), { reminderId: "../x" }))).toBe("b");
    expect(sessionOf(entry("n1", iso(8), { kind: "general" }))).toBeNull();
  });

  it("the day an entry came: its id's, else its time's in the phone's zone", () => {
    expect(entryDay(entry("r:rem-1@2026-12-05", iso(0, 10)), TZ)).toBe("2026-12-05");
    // 11:30 PM in Chicago is the next day in UTC.
    expect(entryDay(entry("n1", iso(23, 30, "2026-12-05")), TZ)).toBe("2026-12-05");
    expect(entryDay(entry("r:rem-1@x", iso(23, 30, "2026-12-05")), TZ)).toBe("2026-12-05");
  });
});

describe("the bell's list: only what is still to pray (stillToPray)", () => {
  const today = entry("r:a@2026-12-06", iso(8), { reminderId: "a" });
  const dated = entry("r:a:2026-12-06@2026-12-06", iso(8), { reminderId: "a" });
  const yesterday = entry("r:a@2026-12-05", iso(8, 0, "2026-12-05"), { reminderId: "a" });
  const tomorrow = entry("r:a@2026-12-07", iso(8, 0, "2026-12-07"), { reminderId: "a" });
  const other = entry("r:b@2026-12-06", iso(8), { reminderId: "b" });
  const readings = entry("readings:2026-12-06@2026-12-06", iso(8), { kind: "readings" });
  const general = entry("n1", iso(8), { kind: "general" });
  const all = [tomorrow, today, dated, other, readings, general, yesterday];

  it("its prayer marked prayed that day: gone, whenever on the day it was prayed", () => {
    for (const prayed of [mark("a", 9), mark("a", 6, 30)]) {
      expect(prayedFor(today, [prayed])).toBe(true);
      expect(prayedFor(dated, [prayed])).toBe(true);
    }
    expect(stillToPray(all, [mark("a", 9)])).toEqual([tomorrow, other, readings, general]);
  });

  it("yesterday's, prayed this morning: gone too; tomorrow's is still to pray", () => {
    expect(prayedFor(yesterday, [mark("a", 7)])).toBe(true);
    expect(prayedFor(tomorrow, [mark("a", 7)])).toBe(false);
    // Prayed the day before it came: not this one's.
    expect(prayedFor(today, [mark("a", 9, 0, "2026-12-05")])).toBe(false);
  });

  it("the readings by their own mark; a notice that is no prayer's always stays", () => {
    expect(stillToPray(all, [mark(READINGS_SESSION, 9)])).toEqual(
      all.filter((e) => e !== readings),
    );
    expect(prayedFor(general, [mark("a", 9), mark(READINGS_SESSION, 9)])).toBe(false);
  });

  it("the very same list when nothing is hidden (nothing is drawn again)", () => {
    expect(stillToPray(all, [])).toBe(all);
    expect(stillToPray(all, [mark("zzz", 9)])).toBe(all);
    expect(stillToPray([], [mark("a", 9)])).toEqual([]);
  });

  it("kept as they were: Mark as not prayed brings them back, unread, and the dot with them", async () => {
    // Their reminders are in Saved (1.5 round 4: one removed takes its entries with it).
    useReminders.setState({ items: [reminder({ id: "a" }), reminder({ id: "b" })] });
    useInbox.setState({ entries: [today, { ...other, readAt: iso(9) }] });
    const hook = await renderHook(() => ({ list: useBellEntries(), unread: useUnreadToPray() }));
    expect(hook.result.current.list.map((e) => e.id)).toEqual([today.id, other.id]);
    expect(hook.result.current.unread).toBe(1);
    // Worked out once: the same list until either list changes.
    const first = hook.result.current.list;
    await hook.rerender({});
    expect(hook.result.current.list).toBe(first);
    const nine = time(9);
    await act(async () => void completeSession("a", nine));
    expect(hook.result.current.list.map((e) => e.id)).toEqual([other.id]);
    expect(hook.result.current.unread).toBe(0);
    expect(useInbox.getState().entries[0]).toEqual(today);
    await act(async () => undoSession("a", nine));
    expect(hook.result.current.list.map((e) => e.id)).toEqual([today.id, other.id]);
    expect(hook.result.current.unread).toBe(1);
  });
});

describe("a notification of the system (noticePrayed)", () => {
  const eight = time(8).getTime();

  it("delivered when the system says, in milliseconds or in seconds", () => {
    expect(deliveredAt({ date: eight }, 1)).toBe(eight);
    expect(deliveredAt({ date: eight / 1000 }, 1)).toBe(eight);
    for (const date of [undefined, null, 0, -5, NaN, "8:00"])
      expect(deliveredAt({ date }, 7)).toBe(7);
  });

  it("for its own request, or for each prayer a notice for several names", () => {
    expect(noticeParts(notice("r:a"))).toEqual(["r:a"]);
    expect(noticeParts(notice("several:480:k", eight, { several: "r:a r:b:2026-12-06" }))).toEqual([
      "r:a",
      "r:b:2026-12-06",
    ]);
    expect(noticeParts({ request: null })).toEqual([]);
    expect(noticeParts({})).toEqual([]);
  });

  it("prayed once every prayer it is for is prayed, on the day it came or since", () => {
    const done = [mark("a", 9)];
    expect(noticePrayed(notice("r:a", eight), done, TZ)).toBe(true);
    expect(noticePrayed(notice("r:a", time(8, 0, "2026-12-05").getTime()), done, TZ)).toBe(true);
    expect(noticePrayed(notice("r:a", time(8, 0, "2026-12-07").getTime()), done, TZ)).toBe(false);
    expect(noticePrayed(notice("r:b", eight), done, TZ)).toBe(false);
    const both = notice("several:480:k", eight, { several: "r:a r:b" });
    expect(noticePrayed(both, done, TZ)).toBe(false);
    expect(noticePrayed(both, [...done, mark("b", 10)], TZ)).toBe(true);
    // One the app cannot read stays as it is.
    const odd = notice("several:480:k", eight, { several: "r:a x:1" });
    expect(noticePrayed(odd, [...done, mark("b", 10)], TZ)).toBe(false);
    expect(noticePrayed(notice("other-app", eight), done, TZ)).toBe(false);
    expect(noticePrayed({}, done, TZ)).toBe(false);
  });
});

describe("a reminder that comes while the app is open (the handler)", () => {
  const SHOWN: NotificationBehavior = {
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  };
  const now = () => notice("r:a", Date.now());
  // The reminders that ring are in Saved (1.5 round 4: one removed is not shown, inbox-removed).
  const SAVED = [reminder({ id: "a" }), reminder({ id: "b" })];
  beforeEach(() => useReminders.setState({ items: SAVED }));

  it("is shown, with its sound, while its prayer is still to pray", async () => {
    await expect(notificationBehavior(now())).resolves.toEqual(SHOWN);
  });

  it("is not shown once its prayer was prayed today; a notice for several, once all were", async () => {
    useCompletions.getState().complete("a", todayHere(), new Date());
    await expect(notificationBehavior(now())).resolves.toEqual({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
    const several = notice("several:480:k", Date.now(), { several: "r:a r:b" });
    await expect(notificationBehavior(several)).resolves.toEqual(SHOWN);
    useCompletions.getState().complete("b", todayHere(), new Date());
    await expect(notificationBehavior(several)).resolves.toMatchObject({ shouldShowList: false });
  });

  it("never throws: whatever fails, the reminder is shown", async () => {
    for (const odd of [null, undefined, 7, "r:a", { request: { identifier: 5 } }, []]) {
      await expect(notificationBehavior(odd)).resolves.toEqual(SHOWN);
    }
    useCompletions.getState().complete("a", todayHere(), new Date());
    jest.spyOn(useCompletions, "getState").mockImplementation(() => {
      throw new Error("not read");
    });
    await expect(notificationBehavior(now())).resolves.toEqual(SHOWN);
  });

  it("is the one the app gives the system (src/reminders/scheduler.ts)", async () => {
    let handler: ((n: unknown) => Promise<NotificationBehavior>) | null = null;
    let completions: typeof useCompletions | null = null;
    let reminders: typeof useReminders | null = null;
    const { setInterval: every } = globalThis;
    globalThis.setInterval = (() => 0) as never; // the look at the zone, once a minute
    try {
      jest.isolateModules(() => {
        Object.assign(jest.requireMock<object>("expo-notifications"), {
          setNotificationHandler: (h: { handleNotification: typeof handler }) => {
            handler = h.handleNotification;
          },
        });
        completions = jest.requireActual<{ useCompletions: typeof useCompletions }>(
          "@/inbox/completions",
        ).useCompletions;
        reminders = jest.requireActual<{ useReminders: typeof useReminders }>(
          "@/store/reminders",
        ).useReminders;
        jest
          .requireActual<{ startReminders: () => void }>("@/reminders/scheduler")
          .startReminders();
      });
      await Promise.all([ready(completions!), ready(reminders!)]);
      reminders!.setState({ items: SAVED });
      const n = now();
      await expect(handler!(n)).resolves.toEqual(SHOWN);
      completions!.getState().complete("a", todayHere(), new Date());
      await expect(handler!(n)).resolves.toMatchObject({ shouldShowBanner: false });
    } finally {
      globalThis.setInterval = every;
    }
  });
});

describe("Notification Center is cleared of what has been prayed", () => {
  const eight = time(8).getTime();
  const ten = time(10).getTime();
  const shown = [
    notice("r:a", eight),
    notice("several:480:k", eight, { several: "r:a r:b" }),
    notice("r:b", eight),
    notice("readings:2026-12-06", eight),
    notice("other-app", eight),
  ];
  const dismissed = () => N.dismissNotificationAsync.mock.calls.map(([id]) => id as string);
  // Their reminders, and the readings, are in Saved (1.5 round 4: one removed lets its go).
  beforeEach(() =>
    useReminders.setState({
      items: [reminder({ id: "a" }), reminder({ id: "b" })],
      readings: { enabled: true, days: [], church: null, unavailable: false },
    }),
  );

  it("each one all of whose prayers are prayed; a notice for several waits for the last", async () => {
    useCompletions.setState({ items: [mark("a", 9)] });
    await clearPrayed(shown, ten);
    expect(dismissed()).toEqual(["r:a"]);
    useCompletions.setState({ items: [mark("a", 9), mark("b", 9, 30), mark(READINGS_SESSION, 9)] });
    N.dismissNotificationAsync.mockClear();
    await clearPrayed(shown, ten);
    expect(dismissed()).toEqual(["r:a", "several:480:k", "r:b", "readings:2026-12-06"]);
  });

  it("what cannot be cleared stays, and the rest goes all the same; it never throws", async () => {
    useCompletions.setState({ items: [mark("a", 9), mark("b", 9)] });
    N.dismissNotificationAsync.mockRejectedValueOnce(new Error("gone"));
    await clearPrayed(shown, ten);
    expect(dismissed()).toEqual(["r:a", "several:480:k", "r:b"]);
    N.getPresentedNotificationsAsync.mockRejectedValueOnce(new Error("not read"));
    await expect(clearPrayed(undefined, ten)).resolves.toBeUndefined();
    await expect(clearPrayed([null as never, {} as never], ten)).resolves.toBeUndefined();
  });

  it("nothing prayed: nothing is touched", async () => {
    await clearPrayed(shown, ten);
    expect(N.dismissNotificationAsync).not.toHaveBeenCalled();
  });

  it("at launch and on each return (checkInbox): what came while the app was closed", async () => {
    // Prayed at 7, before the 8 o'clock reminder came with the app closed.
    useCompletions.setState({ items: [mark("a", 7)] });
    useReminders.setState({
      items: [reminder({ id: "a", hour: 8 }), reminder({ id: "b", hour: 8 })],
    });
    N.getPresentedNotificationsAsync.mockResolvedValue(shown);
    await checkInbox(() => ten);
    expect(dismissed()).toEqual(["r:a"]);
    // Listed, but not in the bell: only b is still to pray.
    const entries = useInbox.getState().entries;
    expect(entries.map((e) => e.id).sort()).toEqual(
      ["r:a@2026-12-06", "r:b@2026-12-06", "readings:2026-12-06@2026-12-06"].sort(),
    );
    expect(
      stillToPray(entries, useCompletions.getState().items)
        .map((e) => e.id)
        .sort(),
    ).toEqual(["r:b@2026-12-06", "readings:2026-12-06@2026-12-06"].sort());
    // b prayed by the next return: it goes, and the notice for both with it.
    useCompletions.setState({ items: [mark("a", 7), mark("b", 10, 30)] });
    N.dismissNotificationAsync.mockClear();
    await checkInbox(() => ten + 3_600_000);
    expect(dismissed()).toEqual(["r:a", "several:480:k", "r:b"]);
  });

  it("Complete and Pray along clear their prayer's at once", async () => {
    N.getPresentedNotificationsAsync.mockResolvedValue(shown);
    expect(completeSession("a", time(9))).toBe(true);
    await flush();
    expect(dismissed()).toEqual(["r:a"]);
    N.dismissNotificationAsync.mockClear();
    expect(markPrayedAlong("b", time(9, 5))).toBe(true);
    await flush();
    expect(dismissed()).toEqual(["r:a", "several:480:k", "r:b"]);
  });
});

describe("Pray along prayed to its end marks its prayer prayed", () => {
  const am = reminder({ id: "r-am", hour: 7 });
  const pm = reminder({ id: "r-pm", hour: 18 });
  const hail = reminder({ id: "r-hm", kind: "prayer", hour: 8, prayer: HAIL_MARY });
  const sunday = reminder({ id: "r-sun", hour: 9, repeat: { kind: "weekly", weekday: 0 } });
  const base = { reminders: [am, pm, hail], entries: [], done: [], tz: TZ };
  const rosary = (h: number, m = 0, over: Partial<Parameters<typeof sessionPrayedAlong>[0]> = {}) =>
    sessionPrayedAlong({ ...base, pages: [ROSARY_PATH], now: time(h, m), ...over });

  it("reads a page as reminders name it", () => {
    expect(plainPage("/prayers/hail-mary?title=Hail%20Mary&session=r-hm")).toBe(
      "/prayers/hail-mary",
    );
    expect(plainPage("/prayers/hail-mary/#top")).toBe("/prayers/hail-mary");
    expect(plainPage("/prayers/ave%20maria")).toBe("/prayers/ave maria");
    expect(plainPage("/x%E0")).toBe("/x%E0");
    expect(plainPage("/")).toBe("/");
    expect(plainPage("")).toBe("/");
  });

  it("the latest reminder of that prayer whose time has come today, not prayed yet; never one still to come", () => {
    // 1.5 review (INBOX-1): a reminder still ahead is never marked, so it still comes and shows.
    expect(rosary(6, 50)).toBeNull();
    expect(rosary(7, 0)).toBe("r-am");
    expect(rosary(12, 30)).toBe("r-am");
    expect(rosary(17, 55)).toBe("r-am");
    expect(rosary(12, 0, { done: [mark("r-am", 7)] })).toBeNull();
    expect(rosary(17, 55, { done: [mark("r-am", 7)] })).toBeNull();
    // Both have come: the latest; once it is prayed, the one before it.
    expect(rosary(18, 30)).toBe("r-pm");
    expect(rosary(19, 0, { done: [mark("r-pm", 18, 5)] })).toBe("r-am");
    expect(rosary(19, 0, { done: [mark("r-am", 7), mark("r-pm", 18)] })).toBeNull();
    // Another prayer's page is not the Rosary's.
    expect(sessionPrayedAlong({ ...base, pages: [CHAPLET_PATH], now: time(7) })).toBeNull();
    expect(
      sessionPrayedAlong({ ...base, pages: ["/prayers/hail-mary?session=x"], now: time(21) }),
    ).toBe("r-hm");
    expect(
      sessionPrayedAlong({ ...base, pages: ["/prayers/hail-mary?session=x"], now: time(7, 59) }),
    ).toBeNull();
  });

  it("the Angelus at 6, 12 and 18, prayed along at 10:00: the 6 o'clock one only; noon and 6 PM still come and show", async () => {
    const ANGELUS = { type: "prayer", slug: "angelus", title: "The Angelus" };
    const angelus = (id: string, hour: number) =>
      reminder({ id, kind: "prayer", hour, prayer: ANGELUS });
    const reminders = [angelus("a6", 6), angelus("a12", 12), angelus("a18", 18)];
    const six = entry("r:a6@2026-12-06", iso(6), { reminderId: "a6", url: "/prayers/angelus" });
    const id = sessionPrayedAlong({
      pages: ["/prayers/angelus"],
      reminders,
      entries: [six],
      done: [],
      now: time(10),
      tz: TZ,
    });
    expect(id).toBe("a6");
    const done = [mark("a6", 10)];
    // The notice they answered leaves the bell (and Notification Center).
    expect(stillToPray([six], done)).toEqual([]);
    expect(noticePrayed(notice("r:a6", time(6).getTime()), done, TZ)).toBe(true);
    // Noon and 6 PM are not prayed: they come, and show, banner, sound and all.
    expect(noticePrayed(notice("r:a12", time(12).getTime()), done, TZ)).toBe(false);
    expect(noticePrayed(notice("r:a18", time(18).getTime()), done, TZ)).toBe(false);
    useCompletions.setState({ items: done });
    useReminders.setState({ items: reminders });
    jest.useFakeTimers({ now: time(12) });
    await expect(notificationBehavior(notice("r:a12", time(12).getTime()))).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });

  it("the Chaplet at 3 PM, prayed along at 8:00: nothing is marked, and the 3 PM reminder comes and shows", async () => {
    const chaplet = reminder({ id: "c15", kind: "chaplet", hour: 15 });
    const p = { pages: [CHAPLET_PATH], reminders: [chaplet], entries: [], done: [], tz: TZ };
    expect(sessionPrayedAlong({ ...p, now: time(8) })).toBeNull();
    useReminders.setState({ items: [chaplet] });
    jest.useFakeTimers({ now: time(15) });
    await expect(notificationBehavior(notice("r:c15", time(15).getTime()))).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
    // Prayed along once its time has come: it is the 3 PM one's.
    expect(sessionPrayedAlong({ ...p, now: time(15, 30) })).toBe("c15");
  });

  it("begun on a reminder's own page: that one's once its time has come, or nobody's (prayed already, or still to come)", () => {
    expect(rosary(18, 30, { startedIn: "r-pm" })).toBe("r-pm");
    // Begun on the morning's page in the evening: the morning's, the page's own.
    expect(rosary(19, 0, { startedIn: "r-am" })).toBe("r-am");
    // Begun on the evening's page in the morning: its time has not come, so it still comes.
    expect(rosary(6, 50, { startedIn: "r-pm" })).toBeNull();
    expect(rosary(12, 0, { startedIn: "r-pm" })).toBeNull();
    // Complete pressed on the morning's page, then prayed along to the end there: the evening's
    // reminder still comes.
    expect(rosary(7, 30, { startedIn: "r-am", done: [mark("r-am", 7, 5)] })).toBeNull();
    expect(rosary(18, 30, { startedIn: "r-am", done: [mark("r-am", 7, 5)] })).toBeNull();
    // Begun on another prayer's session page: that page's session is not this prayer's.
    expect(rosary(7, 30, { startedIn: "r-hm" })).toBe("r-am");
    // A reminder of another day of the week, begun on its page: it does not come today, so
    // marking it hides nothing still to come.
    const friday = reminder({ id: "r-fri", hour: 20, repeat: { kind: "weekly", weekday: 5 } });
    expect(rosary(9, 0, { reminders: [am, pm, friday], startedIn: "r-fri" })).toBe("r-fri");
  });

  it("one that does not come today: the one still waiting in the bell, else none", () => {
    const monday = "2026-12-07";
    const now = time(12, 0, monday);
    const waiting = entry("r:r-sun@2026-12-06", iso(9), { reminderId: "r-sun" });
    const p = { reminders: [sunday], done: [], tz: TZ, pages: [ROSARY_PATH], now };
    expect(sessionPrayedAlong({ ...p, entries: [waiting] })).toBe("r-sun");
    expect(sessionPrayedAlong({ ...p, entries: [] })).toBeNull();
    // Yesterday's evening Rosary still waits in the bell, and tonight's has not come yet: marked
    // today, tonight's would be hidden, so it is marked on yesterday's day (round 1, a nit).
    const evening = entry("r:r-pm@2026-12-06", iso(18), { reminderId: "r-pm" });
    expect(
      occurrencePrayedAlong({
        ...base,
        reminders: [pm],
        entries: [evening],
        pages: [ROSARY_PATH],
        now,
      }),
    ).toEqual({ id: "r-pm", day: "2026-12-06" });
    // Its notice of today itself waiting (its time moved later after it came): not marked, so
    // the one still to come today shows.
    const moved = entry("r:r-pm@2026-12-07", iso(9, 0, monday), { reminderId: "r-pm" });
    expect(
      sessionPrayedAlong({ ...base, reminders: [pm], entries: [moved], pages: [ROSARY_PATH], now }),
    ).toBeNull();
    // Off, or not one the app would write: never.
    expect(
      sessionPrayedAlong({
        ...base,
        reminders: [{ ...am, enabled: false }],
        pages: [ROSARY_PATH],
        now,
      }),
    ).toBeNull();
    expect(
      sessionPrayedAlong({
        ...base,
        reminders: [{ ...am, id: "../x" }],
        pages: [ROSARY_PATH],
        now,
      }),
    ).toBeNull();
  });

  // Round 1 (a nit): with INBOX-1's rule (never a reminder still to come today), the Rosary at
  // 11:30 PM prayed along at 12:10 AM was nobody's: last night's notice stayed in the bell.
  it("prayed along just after midnight: last night's notice, marked on its own day; tonight's still comes and shows", () => {
    const late = reminder({ id: "r-late", hour: 23, minute: 30 });
    const lastNight = entry("r:r-late@2026-12-05", iso(23, 30, "2026-12-05"), {
      reminderId: "r-late",
    });
    const p = {
      reminders: [late],
      entries: [lastNight],
      done: [],
      tz: TZ,
      pages: [ROSARY_PATH],
      now: time(0, 10),
    };
    const lastNights = { id: "r-late", day: "2026-12-05" };
    expect(occurrencePrayedAlong(p)).toEqual(lastNights);
    // Begun on its page, opened from that notice: the same.
    expect(occurrencePrayedAlong({ ...p, startedIn: "r-late" })).toEqual(lastNights);
    // Nothing of it waiting in the bell: nothing is marked, begun on its page or not.
    expect(occurrencePrayedAlong({ ...p, entries: [] })).toBeNull();
    expect(occurrencePrayedAlong({ ...p, entries: [], startedIn: "r-late" })).toBeNull();
    // Its time come today: today's, as before.
    expect(occurrencePrayedAlong({ ...p, now: time(23, 40) })).toEqual({
      id: "r-late",
      day: DAY,
    });
    // So marked, last night's leaves the bell and Notification Center; tonight's is not prayed.
    const done = [{ id: "r-late", date: "2026-12-05", at: iso(0, 10) }];
    expect(stillToPray([lastNight], done)).toEqual([]);
    expect(noticePrayed(notice("r:r-late", time(23, 30, "2026-12-05").getTime()), done, TZ)).toBe(
      true,
    );
    expect(noticePrayed(notice("r:r-late", time(23, 30).getTime()), done, TZ)).toBe(false);
    expect(isDone(done, "r-late", DAY)).toBe(false);
  });

  describe("watched on the player", () => {
    const key = targetKey({ kind: "rosary", set: "joyful", chosen: "en" });
    const prayed = () =>
      useCompletions
        .getState()
        .items.map((c) => c.id)
        .sort();
    const pray = (seen: ReturnType<typeof watchPrayedAlong>, k = key) => {
      seen({ key: k, state: "preparing" });
      seen({ key: k, state: "playing" });
      seen({ key: k, state: "finished" });
    };

    beforeEach(() => {
      // The morning's Rosary (7:00) has come; the Hail Mary (8:00) and the evening's (18:00) not.
      jest.useFakeTimers({ now: time(7, 20) });
      useReminders.setState({ items: [am, pm, hail] });
    });

    it("to its end: the reminder's, prayed today, as Complete marks it (the streak counted it already)", () => {
      const seen = watchPrayedAlong();
      pray(seen);
      expect(prayed()).toEqual(["r-am"]);
      expect(isDone(useCompletions.getState().items, "r-am", DAY)).toBe(true);
      expect(recordCompleted).not.toHaveBeenCalled();
      // "Finished" said again when the speed is changed afterwards: nothing more.
      seen({ key, state: "finished" });
      expect(prayed()).toEqual(["r-am"]);
    });

    it("to its end before any of its reminders has come today: nothing is marked, and they all still come", async () => {
      jest.setSystemTime(time(6, 50));
      pray(watchPrayedAlong());
      expect(prayed()).toEqual([]);
      jest.setSystemTime(time(7));
      await expect(notificationBehavior(notice("r:r-am", Date.now()))).resolves.toMatchObject({
        shouldShowBanner: true,
        shouldPlaySound: true,
      });
    });

    it("begun on the page of a reminder still to come today: nothing is marked, and it still comes", async () => {
      const seen = watchPrayedAlong();
      const left = noteSessionInFront("r-pm");
      pray(seen);
      left();
      expect(prayed()).toEqual([]);
      jest.setSystemTime(time(18));
      await expect(notificationBehavior(notice("r:r-pm", Date.now()))).resolves.toMatchObject({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
      });
    });

    it("just after midnight: last night's notice goes from the bell and Notification Center; tonight's comes and shows", async () => {
      const late = reminder({ id: "r-late", hour: 23, minute: 30 });
      useReminders.setState({ items: [late] });
      const lastNight = time(23, 30, "2026-12-05");
      useInbox.setState({
        entries: [
          entry("r:r-late@2026-12-05", lastNight.toISOString(), {
            reminderId: "r-late",
            url: ROSARY_PATH,
          }),
        ],
      });
      for (const startedIn of [null, "r-late"]) {
        useCompletions.setState({ items: [] });
        N.dismissNotificationAsync.mockClear();
        N.getPresentedNotificationsAsync.mockResolvedValue([
          notice("r:r-late", lastNight.getTime()),
        ]);
        jest.setSystemTime(time(0, 10));
        const seen = watchPrayedAlong();
        // Opened from last night's notice, or not.
        const left = startedIn ? noteSessionInFront(startedIn) : () => undefined;
        pray(seen);
        left();
        expect(useCompletions.getState().items).toEqual([
          { id: "r-late", date: "2026-12-05", at: time(0, 10).toISOString() },
        ]);
        await act(async () => {
          await jest.advanceTimersByTimeAsync(0);
        });
        expect(stillToPray(useInbox.getState().entries, useCompletions.getState().items)).toEqual(
          [],
        );
        expect(N.dismissNotificationAsync.mock.calls.map(([id]) => id)).toEqual(["r:r-late"]);
        // Not prayed today: tonight's comes, banner, sound and all.
        expect(isDone(useCompletions.getState().items, "r-late", DAY)).toBe(false);
        jest.setSystemTime(time(23, 30));
        await expect(notificationBehavior(notice("r:r-late", Date.now()))).resolves.toEqual({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        });
      }
    });

    it("the Angelus at 6, 12 and 18 prayed along at 10:00: the 6 o'clock notice goes, noon's still comes and shows", async () => {
      const ANGELUS = { type: "prayer", slug: "angelus", title: "The Angelus" };
      const angelus = (id: string, hour: number) =>
        reminder({ id, kind: "prayer", hour, prayer: ANGELUS });
      useReminders.setState({ items: [angelus("a6", 6), angelus("a12", 12), angelus("a18", 18)] });
      const six = entry("r:a6@2026-12-06", iso(6), {
        reminderId: "a6",
        url: "/prayers/angelus",
      });
      useInbox.setState({ entries: [six] });
      N.getPresentedNotificationsAsync.mockResolvedValue([notice("r:a6", time(6).getTime())]);
      jest.setSystemTime(time(10));
      pray(watchPrayedAlong(), targetKey({ kind: "prayer", slug: "angelus" }));
      expect(prayed()).toEqual(["a6"]);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      // Gone from the bell and from Notification Center.
      expect(stillToPray(useInbox.getState().entries, useCompletions.getState().items)).toEqual([]);
      expect(N.dismissNotificationAsync.mock.calls.map(([id]) => id)).toEqual(["r:a6"]);
      jest.setSystemTime(time(12));
      await expect(notificationBehavior(notice("r:a12", Date.now()))).resolves.toEqual({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      });
    });

    it("the Chaplet at 3 PM prayed along at 8:00: nothing is marked; at 3 PM its reminder shows", async () => {
      useReminders.setState({ items: [reminder({ id: "c15", kind: "chaplet", hour: 15 })] });
      jest.setSystemTime(time(8));
      pray(
        watchPrayedAlong(),
        targetKey({ kind: "guide", slug: "how-to-pray-the-divine-mercy-chaplet" }),
      );
      expect(prayed()).toEqual([]);
      jest.setSystemTime(time(15));
      await expect(notificationBehavior(notice("r:c15", Date.now()))).resolves.toEqual({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      });
    });

    it("stopped, or failed, before its end: nothing", () => {
      const seen = watchPrayedAlong();
      for (const end of ["stopped", "error", "idle"] as const) {
        seen({ key, state: "preparing" });
        seen({ key, state: "playing" });
        seen({ key, state: end });
      }
      expect(prayed()).toEqual([]);
    });

    it("begun on a session's page: that session's, also once the page is left and after a pause", () => {
      // Evening: both Rosaries have come.
      jest.setSystemTime(time(18, 30));
      const seen = watchPrayedAlong();
      const left = noteSessionInFront("r-pm");
      seen({ key, state: "preparing" });
      left();
      seen({ key, state: "paused" });
      seen({ key, state: "preparing" }); // taken up again
      seen({ key, state: "playing" });
      seen({ key, state: "finished" });
      expect(prayed()).toEqual(["r-pm"]);
      // The page gone, a prayer begun elsewhere is guessed again: the morning's.
      pray(seen);
      expect(prayed()).toEqual(["r-am", "r-pm"]);
    });

    it("its language changed on the way is the same prayer; another prayer is its own", () => {
      jest.setSystemTime(time(18, 30));
      const seen = watchPrayedAlong();
      const left = noteSessionInFront("r-pm");
      seen({ key, state: "preparing" });
      left();
      seen({ key: targetKey({ kind: "rosary", set: "joyful", chosen: "es" }), state: "playing" });
      seen({ key: targetKey({ kind: "rosary", set: "joyful", chosen: "es" }), state: "finished" });
      expect(prayed()).toEqual(["r-pm"]);
      pray(seen, targetKey({ kind: "prayer", slug: "hail-mary" }));
      expect(prayed()).toEqual(["r-hm", "r-pm"]);
      // A prayer of no reminder: nothing.
      pray(seen, targetKey({ kind: "prayer", slug: "memorare" }));
      expect(prayed()).toEqual(["r-hm", "r-pm"]);
    });

    it("a devotion prayed along on its own page is that page's reminder", () => {
      const devotion = reminder({
        id: "r-dev",
        kind: "prayer",
        hour: 7,
        prayer: { type: "devotion", slug: "first-fridays", title: "First Fridays" },
      });
      useReminders.setState({ items: [devotion] });
      const k = targetKey({ kind: "guide", slug: "first-fridays-guide" });
      useNowPrayingStore.setState({ origin: { key: k, path: "/devotions/first-fridays" } });
      pray(watchPrayedAlong(), k);
      expect(prayed()).toEqual(["r-dev"]);
    });

    it("never throws, and never stops the prayer", () => {
      const seen = watchPrayedAlong();
      expect(() => pray(seen, "garbage")).not.toThrow();
      jest.spyOn(useReminders, "getState").mockImplementation(() => {
        throw new Error("not read");
      });
      expect(() => pray(seen)).not.toThrow();
      expect(prayed()).toEqual([]);
    });

    it("the app's one player is the one watched", () => {
      startPrayedAlong();
      startPrayedAlong(); // once
      usePlayer.setState({ key, state: "preparing" });
      usePlayer.setState({ state: "playing", index: 3 });
      expect(prayed()).toEqual([]);
      usePlayer.setState({ state: "finished" });
      expect(prayed()).toEqual(["r-am"]);
      usePlayer.setState({ key: null, state: "idle" });
    });
  });

  it("Mark as not prayed takes it back; marked once only; never a page that is no session's", () => {
    useInbox.setState({ entries: [entry("r:r-am@2026-12-06", iso(7), { reminderId: "r-am" })] });
    expect(markPrayedAlong("r-am", time(7, 20))).toBe(true);
    expect(markPrayedAlong("r-am", time(7, 40))).toBe(false);
    expect(stillToPray(useInbox.getState().entries, useCompletions.getState().items)).toEqual([]);
    undoSession("r-am", time(8));
    expect(stillToPray(useInbox.getState().entries, useCompletions.getState().items)).toHaveLength(
      1,
    );
    expect(markPrayedAlong("../x")).toBe(false);
    expect(recordCompleted).not.toHaveBeenCalled();
    // Complete is the one that tells the streak (Pray along told it itself).
    expect(completeSession("r-am", time(8, 5))).toBe(true);
    expect(recordCompleted).toHaveBeenCalledTimes(1);
  });
});

it("one way in for each: the engine is only watched, and the bell reads the one selector", () => {
  const root = path.join(__dirname, "..");
  const files = (dir: string): string[] =>
    fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
      const file = `${dir}/${e.name}`;
      return e.isDirectory() ? files(file) : /\.tsx?$/.test(file) ? [file] : [];
    });
  const code = [...files("src"), ...files("app")].map(
    (file) => [file, fs.readFileSync(path.join(root, file), "utf8")] as const,
  );
  const callersOf = (name: string, home: string) =>
    code
      .filter(([file, text]) => file !== home && new RegExp(`\\b${name}\\(`).test(text))
      .map(([file]) => file)
      .sort();
  expect(callersOf("markPrayedAlong", "src/inbox/session.ts")).toEqual([
    "src/inbox/prayedAlong.ts",
  ]);
  expect(callersOf("startPrayedAlong", "src/inbox/prayedAlong.ts")).toEqual(["src/inbox/feed.ts"]);
  expect(callersOf("noteSessionInFront", "src/inbox/prayedAlong.ts")).toEqual([
    "src/inbox/SessionComplete.tsx",
  ]);
  expect(callersOf("useBellEntries", "src/inbox/visible.ts")).toEqual([
    "src/explore/NotificationsPanel.tsx",
  ]);
  expect(callersOf("useUnreadToPray", "src/inbox/visible.ts")).toEqual([
    "src/components/Screen.tsx",
  ]);
  expect(callersOf("notificationBehavior", "src/inbox/visible.ts")).toEqual([]);
  expect(code.find(([file]) => file === "src/reminders/scheduler.ts")![1]).toContain(
    "setNotificationHandler({ handleNotification: notificationBehavior })",
  );
  // Pray along's engine knows nothing of the inbox.
  const audio = code.filter(([file]) => file.startsWith("src/audio/"));
  expect(audio.filter(([, text]) => /from "@\/inbox/.test(text))).toEqual([]);
});
