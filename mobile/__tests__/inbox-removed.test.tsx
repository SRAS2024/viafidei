/**
 * 1.5 round 4 (the iPhone device check's finding 1): a reminder removed from Saved › Prayers &
 * Devotions never brings back a notification that was prayed. Removing it takes its own
 * notifications out of the bell (prayed or not, the red dot and its count with them) and out of
 * Notification Center; nothing is left that opens its page as a session, and its page opened
 * anyway (an old notification) offers no Complete. Another reminder's notifications, of the same
 * prayer too, stay; a time moved is no removal; and the prayer days never go down. The whole app
 * is drawn (Notification Center is a stand-in that keeps what came until it is dismissed), on
 * iPhone and on Android; assertions are on the accessibility tree and on what is said.
 */
import { renderHook } from "@testing-library/react-native";
import * as Notifications from "expo-notifications";
import fs from "node:fs";
import path from "node:path";
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { useHours } from "@/hours/availability";
import { translate } from "@/i18n";
import { isDone, READINGS_SESSION, useCompletions } from "@/inbox/completions";
import { checkInbox, recordNotifications } from "@/inbox/feed";
import { clearPrayed } from "@/inbox/session";
import { useInbox } from "@/inbox/store";
import { notificationBehavior, useBellEntries } from "@/inbox/visible";
import { resetMilestonesForTests } from "@/milestones/actions";
import { CARD_STOP_INSET } from "@/mycontent/EntryCard";
import { signedInForTests } from "@/onboarding/gate";
import { at, pathFor, type Reminder } from "@/reminders/model";
import { deviceTimeZone } from "@/screens/time";
import { useFavorites } from "@/store/favorites";
import * as phone from "@/store/phone";
import { usePrayerDays } from "@/store/prayerDays";
import { hourReminders, useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { streakHere } from "@/streak/useStreak";
import { space } from "@/theme/tokens";
import {
  answer,
  heardAll,
  landedOn,
  listen,
  press,
  question,
  quiet,
  said,
  settle,
} from "./support/app";
import { reminderResponse, tap } from "./support/outside";
import { windowPlaces } from "./support/places";
import { routesOn, type Rendered } from "./support/routes";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-notifications", () => require("./support/outside").notifications());
jest.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));
/** No page is served (the Hours probe answers 404); Saved's own lists are empty. */
jest.mock("@/api/index", () => {
  const { ApiError: Refused } = jest.requireActual("@/api/errors");
  const missing = async () => {
    throw new Refused("not_found", 404);
  };
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: missing,
      store: async () => undefined,
      keep: async () => undefined,
      send: async (method: string, p: string) => {
        if (method === "GET" && p.startsWith("/me/journal?")) {
          return { items: [], page: { hasMore: false } };
        }
        if (method === "GET" && p.startsWith("/me/milestones?")) {
          return { items: [], page: { number: 1, size: 100, total: 0, count: 1 } };
        }
        return missing();
      },
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
      me: async () => null,
      logout: async () => undefined,
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(90_000);
const was = Platform.OS;

const TZ = deviceTimeZone();
const DAY = "2026-12-12";
const time = (h: number, m = 0) => at(DAY, h, m, TZ).getTime();
const prayer = (id: string, slug: string, title: string, hour: number, minute = 0): Reminder => ({
  id,
  kind: "prayer",
  enabled: true,
  hour,
  minute,
  repeat: { kind: "daily" },
  prayer: { type: "prayer", slug, title },
});
const daily = (id: string, kind: "rosary" | "chaplet", hour: number, minute = 0): Reminder => ({
  id,
  kind,
  enabled: true,
  hour,
  minute,
  repeat: { kind: "daily" },
});

// The five of the device check: they came at 2:50, 2:55 and 3:00 AM.
const LITANY = prayer("rem-litany", "litany-of-loreto", "Litany of Loreto", 2, 50);
const MEMORARE = prayer("rem-memorare", "memorare", "Memorare", 2, 50);
const HAIL_MARY = prayer("rem-hail", "hail-mary", "Hail Mary", 2, 55);
const ROSARY = daily("rem-rosary", "rosary", 3);
const CHAPLET = daily("rem-chaplet", "chaplet", 3);
const FIVE = [LITANY, MEMORARE, HAIL_MARY, ROSARY, CHAPLET];
const TITLES: Record<string, string> = {
  [LITANY.id]: "Litany of Loreto",
  [MEMORARE.id]: "Memorare",
  [HAIL_MARY.id]: "Hail Mary",
  [ROSARY.id]: "The Rosary",
  [CHAPLET.id]: "The Divine Mercy Chaplet",
};
// The same prayer twice: Hail Mary in the morning and in the evening.
const MORNING = prayer("rem-am", "hail-mary", "Hail Mary", 7);
const EVENING = prayer("rem-pm", "hail-mary", "Hail Mary", 21);

const OFF = { enabled: false, days: [], church: null, unavailable: false };
// A moment of prayer (a reminder with no page of its own), at 2:55.
const MOMENT: Reminder = {
  id: "rem-moment",
  kind: "general",
  enabled: true,
  hour: 2,
  minute: 55,
  repeat: { kind: "daily" },
};
/** Morning Prayer chosen (the Hours are served), with the other six as they are. */
const MORNING_HOUR = () => {
  const hours = hourReminders().map((h) => (h.id === "hour-morning" ? { ...h, enabled: true } : h));
  return { hours, morning: hours.find((h) => h.id === "hour-morning")! };
};

type Notice = {
  date: number;
  request: { identifier: string; content: { title: string; body: string; data: object } };
};
/** Notification Center, as the system keeps it: what came, until it is dismissed. */
let center: Notice[] = [];
/** A reminder's notification, as the scheduler gives it and the system delivers it. */
const came = (r: Reminder, title = TITLES[r.id] ?? r.prayer?.title ?? r.id): Notice => ({
  date: time(r.hour, r.minute),
  request: {
    identifier: `r:${r.id}`,
    content: {
      title,
      body: "It is time to pray.",
      data: { kind: r.kind, reminderId: r.id, url: pathFor(r) },
    },
  },
});
const readingsCame = (): Notice => ({
  date: time(8),
  request: {
    identifier: `readings:${DAY}`,
    content: { title: "Today's readings", body: "", data: { kind: "readings" } },
  },
});
const inCenter = () => center.map((n) => n.request.identifier).sort();
const dismissed = () =>
  jest.mocked(Notifications.dismissNotificationAsync).mock.calls.map(([id]) => id as string);

/**
 * The app opened at `now` on Explore's main page, after what is in Notification Center came while
 * it was closed (listed in the bell as the launch lists it, src/inbox/feed.ts).
 */
async function launch(os: "ios" | "android", now: number): Promise<Rendered> {
  jest.useFakeTimers({ now });
  recordNotifications(center);
  useInbox.getState().setCheckedAt(new Date(now).toISOString());
  const r = await renderRouter(routesOn(os), { initialUrl: "/" });
  await settle();
  return r;
}
const go = async (url: string, how: "navigate" | "push" = "navigate") => {
  await act(async () => (how === "push" ? router.push(url) : router.navigate(url)));
  await settle();
};
/** Saved › Prayers & Devotions, as its card on Saved's first page opens it. */
const openPrayers = async () => {
  await go("/my-content");
  await go("/saved/prayers-devotions", "push");
};

const hidden = { includeHiddenElements: true } as const;
/**
 * What the screen reader says of the bell, besides its name: "Unread: n" while one is unread
 * (VoiceOver: its value, after "collapsed"; TalkBack: with its name, the state said by itself).
 */
const bellSays = () => {
  const bell = screen.getByTestId("header-bell");
  return (
    Platform.OS === "ios" ? bell.props.accessibilityValue?.text : bell.props.accessibilityLabel
  ) as string;
};
const bellWith = (unread: number) =>
  Platform.OS === "ios"
    ? unread
      ? `collapsed, Unread: ${unread}`
      : "collapsed"
    : unread
      ? `Notifications, Unread: ${unread}`
      : "Notifications";
const dot = () => screen.queryByTestId("header-bell-dot", hidden) !== null;
const rows = () =>
  screen.queryAllByTestId(/^inbox-/).map((n) => (n.props.testID as string).slice("inbox-".length));
const NOTHING_NOW =
  "No notifications right now. Prayers marked as prayed disappear from this list.";

/**
 * Explore's main page: what the screen reader says of its bell, and whether the red dot is drawn;
 * then the bell's panel opened (while it is open, it is all the screen reader reaches).
 */
async function openBell(): Promise<[string, boolean]> {
  await go("/");
  const before: [string, boolean] = [bellSays(), dot()];
  await press("header-bell");
  await settle();
  return before;
}
async function closeBell(): Promise<void> {
  await press("notifications-close");
  await settle();
}
/** Removed with Remove in its editor (Saved › Prayers & Devotions › Edit), as on the device. */
async function removeInEditor(id: string): Promise<void> {
  await press(`praying-${id}-edit`);
  await settle();
  expect(screen.getByTestId("screen-reminder-edit")).toBeTruthy();
  await press("reminder-delete");
  await settle(1500);
}
/** Removed with its card's Remove (or the screen reader's Remove action), once asked. */
async function removeOnCard(
  id: string,
  how: "button" | "action" = "button",
  title = "Remove from Prayers & Devotions?",
): Promise<void> {
  if (how === "button") await press(`praying-${id}-remove`);
  else {
    await act(async () =>
      fireEvent(screen.getByTestId(`praying-${id}-open`), "accessibilityAction", {
        nativeEvent: { actionName: "remove" },
      }),
    );
  }
  expect(question().title).toBe(title);
  await answer(translate("en", "site:profile.saved.remove"));
  await settle(1500);
}
const removedWords = (title: string) => `${title} was removed from Prayers & Devotions.`;
/** Round 8 (lane quiet): the question when another reminder keeps the prayer in Saved. */
const ONE_OF_TWO = "Remove this reminder?";

beforeEach(async () => {
  listen();
  center = [];
  jest
    .mocked(Notifications.getPresentedNotificationsAsync)
    .mockImplementation(async () => [...center] as never);
  jest.mocked(Notifications.dismissNotificationAsync).mockImplementation(async (id: string) => {
    center = center.filter((n) => n.request.identifier !== id);
  });
  jest.mocked(Notifications.dismissNotificationAsync).mockClear();
  resetMilestonesForTests();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: null, church: "roman" });
    // The bell first (its last look forgotten), then the prayers: no change of them lists any.
    useInbox.setState({ entries: [], checkedAt: null });
    useCompletions.setState({ items: [] });
    useReminders.setState({ items: hourReminders(), readings: OFF });
    useFavorites.setState({ items: [] });
    usePrayerDays.setState({ owner: null, days: [], pending: {}, clear: null, marks: {} });
    signedInForTests();
  });
});
afterEach(async () => {
  Object.defineProperty(Platform, "OS", { value: was, configurable: true });
  await act(async () => {
    useInbox.setState({ entries: [], checkedAt: null });
    useReminders.setState({ items: hourReminders(), readings: OFF });
    useCompletions.setState({ items: [] });
  });
});

describe.each(["ios", "android"] as const)("on %s", (os) => {
  beforeEach(() => Object.defineProperty(Platform, "OS", { value: os, configurable: true }));

  it("five came, all were prayed, all were removed in their editor: the bell stays empty, its dot off, and says so as before", async () => {
    useReminders.setState({ items: [...hourReminders(), ...FIVE] });
    center = FIVE.map((r) => came(r));
    await launch(os, time(3, 10));
    expect([bellSays(), dot()]).toEqual([bellWith(5), true]);

    // Each marked prayed with Complete on its card: it leaves the bell and Notification Center.
    await openPrayers();
    for (const r of FIVE) await press(`praying-${r.id}-complete`);
    await settle();
    expect(inCenter()).toEqual([]);
    expect(await openBell()).toEqual([bellWith(0), false]);
    expect(rows()).toEqual([]);
    expect(screen.getByTestId("notifications-empty").props.accessibilityLabel).toBe(NOTHING_NOW);
    await closeBell();

    // Each removed with Remove in its editor.
    await openPrayers();
    for (const r of FIVE) await removeInEditor(r.id);
    expect(said()).toEqual(expect.arrayContaining(FIVE.map((r) => removedWords(TITLES[r.id]!))));
    expect(useReminders.getState().items.filter((r) => FIVE.includes(r))).toEqual([]);

    // The bell: nothing came back. No red dot, no count, and the one stop says, as before, that
    // there is nothing right now.
    expect(await openBell()).toEqual([bellWith(0), false]);
    expect(rows()).toEqual([]);
    const empty = screen.getAllByTestId("notifications-empty");
    expect(empty).toHaveLength(1);
    expect(empty[0]!.props.accessible).toBe(true);
    expect(empty[0]!.props.accessibilityLabel).toBe(NOTHING_NOW);
    expect(screen.getAllByText("No notifications right now.")).toHaveLength(1);
    await closeBell();
    expect([bellSays(), dot()]).toEqual([bellWith(0), false]);
    // Nothing of it was said aloud, and Notification Center has nothing of it either.
    expect(said().filter((s) => /notification/i.test(s))).toEqual([]);
    expect(inCenter()).toEqual([]);
  });

  it("Remove in the editor, not prayed: its notification leaves Notification Center at once, and an Hour chosen again brings back nothing it rang before", async () => {
    const hours = hourReminders().map((h) =>
      h.id === "hour-morning" ? { ...h, enabled: true } : h,
    );
    const morning = hours.find((h) => h.id === "hour-morning")!;
    useReminders.setState({ items: [...hours, HAIL_MARY, ROSARY] });
    center = [came(HAIL_MARY), came(morning, "Morning Prayer"), came(ROSARY)];
    await launch(os, time(7, 30));
    await act(async () => useHours.setState({ available: true }));
    expect([bellSays(), dot()]).toEqual([bellWith(3), true]);
    await openPrayers();
    await removeInEditor(HAIL_MARY.id);
    await removeInEditor(morning.id);
    expect(said()).toEqual(
      expect.arrayContaining([removedWords("Hail Mary"), removedWords("Morning Prayer (Lauds)")]),
    );
    // At once, with no return to the app: only the Rosary's is left.
    expect(inCenter()).toEqual([`r:${ROSARY.id}`]);
    // Morning Prayer chosen again, as the reminder form's Save does: what it rang before it was
    // removed stays out of the bell; the Rosary's is there as it was.
    await act(async () => useReminders.getState().save({ ...morning, enabled: true }));
    await settle();
    expect(await openBell()).toEqual([bellWith(1), true]);
    expect(rows()).toEqual([`r:${ROSARY.id}@${DAY}`]);
    await closeBell();
  });

  it("the card's Remove: its notification still to pray leaves the bell and Notification Center; the evening Hail Mary keeps its own", async () => {
    useReminders.setState({ items: [...hourReminders(), MORNING, EVENING] });
    center = [came(MORNING), came(EVENING)];
    await launch(os, time(21, 30));
    expect([bellSays(), dot()]).toEqual([bellWith(2), true]);

    await openPrayers();
    await removeOnCard(MORNING.id, "button", ONE_OF_TWO);
    // 1.5 round 7 (iOS final F6): the evening one keeps Hail Mary in Saved, and that is said.
    expect(said()).toContain("This reminder was removed. “Hail Mary” stays in Saved.");
    expect(useReminders.getState().items.map((r) => r.id)).not.toContain(MORNING.id);

    // Only the morning one goes, from both: the evening one is another reminder.
    expect(await openBell()).toEqual([bellWith(1), true]);
    expect(rows()).toEqual([`r:${EVENING.id}@${DAY}`]);
    await closeBell();
    expect(inCenter()).toEqual([`r:${EVENING.id}`]);
    expect(dismissed()).not.toContain(`r:${EVENING.id}`);
    // The evening one is still to pray, and is prayed as before.
    expect(isDone(useCompletions.getState().items, EVENING.id, DAY)).toBe(false);
  });

  it("the screen reader's Remove action on the card does the same, prayed or not", async () => {
    useReminders.setState({ items: [...hourReminders(), HAIL_MARY, ROSARY] });
    center = [came(HAIL_MARY), came(ROSARY)];
    await launch(os, time(3, 10));
    await openPrayers();
    await press(`praying-${ROSARY.id}-complete`);
    await settle();
    await removeOnCard(HAIL_MARY.id, "action");
    await removeOnCard(ROSARY.id, "action");
    expect(said()).toEqual(
      expect.arrayContaining([removedWords("Hail Mary"), removedWords("The Rosary")]),
    );
    expect(await openBell()).toEqual([bellWith(0), false]);
    expect(rows()).toEqual([]);
    expect(screen.getByTestId("notifications-empty").props.accessibilityLabel).toBe(NOTHING_NOW);
    await closeBell();
    expect(inCenter()).toEqual([]);
  });

  it("the readings' Remove: today's readings leave the bell and Notification Center", async () => {
    useReminders.setState({
      items: [...hourReminders(), ROSARY],
      readings: { ...OFF, enabled: true },
    });
    center = [readingsCame(), came(ROSARY)];
    await launch(os, time(9));
    expect([bellSays(), dot()]).toEqual([bellWith(2), true]);
    await openPrayers();
    await removeOnCard(READINGS_SESSION);
    expect(useReminders.getState().readings.enabled).toBe(false);
    expect(await openBell()).toEqual([bellWith(1), true]);
    expect(rows()).toEqual([`r:${ROSARY.id}@${DAY}`]);
    await closeBell();
    expect(inCenter()).toEqual([`r:${ROSARY.id}`]);
  });

  it("an Hour no longer prayed (its card's Remove): its notification leaves too, and the Hour stays among the seven, not chosen", async () => {
    const hours = hourReminders().map((h) =>
      h.id === "hour-morning" ? { ...h, enabled: true } : h,
    );
    useReminders.setState({ items: [...hours, ROSARY] });
    const morning = hours.find((h) => h.id === "hour-morning")!;
    center = [came(morning, "Morning Prayer"), came(ROSARY)];
    await launch(os, time(7, 30));
    // The website serves the Hours (their probe has had its answer by now).
    await act(async () => useHours.setState({ available: true }));
    expect([bellSays(), dot()]).toEqual([bellWith(2), true]);
    await openPrayers();
    await removeOnCard(morning.id);
    expect(useReminders.getState().items.find((h) => h.id === morning.id)).toMatchObject({
      enabled: false,
    });
    expect(await openBell()).toEqual([bellWith(1), true]);
    expect(rows()).toEqual([`r:${ROSARY.id}@${DAY}`]);
    await closeBell();
    expect(inCenter()).toEqual([`r:${ROSARY.id}`]);
  });

  it("an old notification of a removed reminder opens its prayer with Back and no Complete", async () => {
    useReminders.setState({ items: [...hourReminders(), HAIL_MARY, ROSARY] });
    center = [came(HAIL_MARY), came(ROSARY)];
    await launch(os, time(3, 10));
    await openPrayers();
    await removeOnCard(HAIL_MARY.id);
    // Tapped all the same (as if it had stayed in Notification Center): the prayer's page opens,
    // as a page with Back, and nothing on it marks a reminder that is no longer there.
    await tap(reminderResponse(HAIL_MARY.id, "Hail Mary", "/prayers/hail-mary"));
    await settle(3000);
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(screen.queryByTestId("session-complete", hidden)).toBeNull();
    expect(screen.queryByRole("button", { name: "Complete" })).toBeNull();
    expect(rows()).toEqual([]);
    // A reminder still in Saved: its notification opens its prayer with Complete, as before.
    await tap(reminderResponse(ROSARY.id, "The Rosary", pathFor(ROSARY)));
    await settle(3000);
    expect(screen.getByTestId("session-complete")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Complete" })).toBeTruthy();
  });
});

describe.each(["ios", "android"] as const)("1.5 round 5 (lane bell) on %s", (os) => {
  beforeEach(() => Object.defineProperty(Platform, "OS", { value: os, configurable: true }));

  it("a moment of prayer's bell row opens its own card on Prayers & Devotions: the reader is put on that card, once, never back on Saved's first link (Pixel r2 F-bellrow)", async () => {
    useReminders.setState({ items: [...hourReminders(), ROSARY, MOMENT] });
    center = [came(ROSARY), came(MOMENT, "A moment of prayer")];
    // The card is in view as the page opens (it is first or near the top).
    windowPlaces(`praying-${MOMENT.id}-open`, 200);
    const r = await launch(os, time(3, 10));
    // As on the device: Saved's first page was left by its Prayers & Devotions card earlier, and
    // that page was still open in the Saved tab when Explore was chosen.
    await go("/my-content");
    await press("saved-prayers");
    await settle();
    await openBell();
    quiet();
    await press(`inbox-r:${MOMENT.id}@${DAY}`);
    await settle(1500);
    expect(r.getPathname()).toBe("/saved/prayers-devotions");
    const focus = heardAll().filter((h) => h.startsWith("focus:"));
    // One move, onto the moment's own card (not the Rosary's, not the heading, not a link of
    // Saved's first page); nothing said twice.
    expect(focus).toEqual([`focus:praying-${MOMENT.id}-open`]);
    expect(landedOn()).toBe(`praying-${MOMENT.id}-open`);
    expect(new Set(said()).size).toBe(said().length);
    // Back returns to Saved's first page.
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    // Opened again from the bell, the page still open in the Saved tab: on the card again.
    await openBell();
    quiet();
    await press(`inbox-r:${MOMENT.id}@${DAY}`);
    await settle(1500);
    expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual([
      `focus:praying-${MOMENT.id}-open`,
    ]);
  });

  it("round 5 repair: the card under the fold is brought into the list's view before the reader is put on it; TalkBack takes no focus out of sight (F-bellrow on the tablet)", async () => {
    useReminders.setState({ items: [...hourReminders(), ROSARY, MOMENT] });
    center = [came(ROSARY), came(MOMENT, "A moment of prayer")];
    // As on the tablet: the card stands under the exact-alarms notice and two cards, below the fold.
    const places = windowPlaces(`praying-${MOMENT.id}-open`, 900);
    const r = await launch(os, time(3, 10));
    await go("/my-content");
    await press("saved-prayers");
    await settle();
    await openBell();
    quiet();
    places.scrolls.mockClear();
    const focusCalls = AccessibilityInfo.sendAccessibilityEvent as unknown as jest.Mock;
    focusCalls.mockClear();
    await press(`inbox-r:${MOMENT.id}@${DAY}`);
    await settle(1500);
    expect(r.getPathname()).toBe("/saved/prayers-devotions");
    // One move, onto the card, and the card stood in the view by then: the list moved before it.
    expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual([
      `focus:praying-${MOMENT.id}-open`,
    ]);
    expect(places.inView()).toBe(true);
    const moved = places.scrolls.mock.invocationCallOrder.at(-1) ?? Infinity;
    const focused = focusCalls.mock.invocationCallOrder.at(-1) ?? -Infinity;
    expect(moved).toBeLessThan(focused);
    expect(new Set(said()).size).toBe(said().length);
  });

  it("round 5 repair: a card that cannot be brought into view by the move leaves the reader on the page's heading, once: the page is always named (F-bellrow on the tablet)", async () => {
    useReminders.setState({ items: [...hourReminders(), ROSARY, MOMENT] });
    center = [came(ROSARY), came(MOMENT, "A moment of prayer")];
    // The list does not move (still laying out): the card stays out of sight.
    const places = windowPlaces(`praying-${MOMENT.id}-open`, 900, false);
    await launch(os, time(3, 10));
    await go("/my-content");
    await press("saved-prayers");
    await settle();
    await openBell();
    quiet();
    await press(`inbox-r:${MOMENT.id}@${DAY}`);
    await settle(1500);
    expect(places.inView()).toBe(false);
    expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual(["focus:screen-title"]);
    // Asked to move a few times at most, then left alone.
    expect(places.scrolls.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("a prayer with two reminders stays saved while one of them is left; the question says so, then the last one's says what goes (Pixel r2 F-unsave-with-reminder)", async () => {
    useReminders.setState({ items: [...hourReminders(), MORNING, EVENING] });
    await act(async () =>
      useFavorites.setState({
        items: [
          {
            id: "hail-mary",
            type: "prayer",
            slug: "hail-mary",
            title: "Hail Mary",
            savedAt: "2026-12-01T00:00:00.000Z",
          },
        ],
      }),
    );
    await launch(os, time(9));
    await openPrayers();
    await removeOnCard(MORNING.id, "button", ONE_OF_TWO);
    expect(question().body).toBe("Only this reminder will be removed. “Hail Mary” stays in Saved.");
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["hail-mary"]);
    expect(screen.getByTestId(`praying-${EVENING.id}`)).toBeTruthy();
    await removeOnCard(EVENING.id);
    expect(question().body).toBe(
      "“Hail Mary” will be removed from Saved, with its reminder. Your downloads stay.",
    );
    expect(useFavorites.getState().items).toEqual([]);
  });

  it("Remove asks of downloads only where there are downloads to speak of: not for a moment of prayer, an Hour or the readings (Pixel r2 F-general-remove-body)", async () => {
    const { hours, morning } = MORNING_HOUR();
    useReminders.setState({
      items: [...hours, MOMENT, HAIL_MARY],
      readings: { ...OFF, enabled: true },
    });
    await launch(os, time(9));
    await act(async () => useHours.setState({ available: true }));
    await openPrayers();
    await removeOnCard(MOMENT.id);
    expect(question().body).toBe(
      "“A moment of prayer” will be removed from Saved, with its reminder.",
    );
    await removeOnCard(morning.id);
    expect(question().body).not.toMatch(/download/i);
    await removeOnCard(READINGS_SESSION);
    expect(question().body).not.toMatch(/download/i);
    await removeOnCard(HAIL_MARY.id);
    expect(question().body).toBe(
      "“Hail Mary” will be removed from Saved, with its reminder. Your downloads stay.",
    );
  });

  it("an Hour removed after it rang and chosen again for later the same day: its new ring is listed in the bell (round 4 inbox nit 1)", async () => {
    const { hours, morning } = MORNING_HOUR();
    useReminders.setState({ items: [...hours, ROSARY] });
    center = [came(morning, "Morning Prayer"), came(ROSARY)];
    await launch(os, time(7, 30));
    await act(async () => useHours.setState({ available: true }));
    await openPrayers();
    await removeOnCard(morning.id);
    expect(inCenter()).toEqual([`r:${ROSARY.id}`]);
    // Chosen again, at 8:00 today (the reminder form's Save).
    const later = { ...morning, enabled: true, hour: 8, minute: 0 };
    await act(async () => useReminders.getState().save(later));
    await settle();
    // A look at Notification Center that was under way lists the 7:00 one again: it stays gone.
    await act(async () => recordNotifications([came(morning, "Morning Prayer")]));
    await settle();
    expect(await openBell()).toEqual([bellWith(1), true]);
    expect(rows()).toEqual([`r:${ROSARY.id}@${DAY}`]);
    await closeBell();
    // 8:00 comes while the app is open: the system shows it and the received listener lists it.
    const again = came(later, "Morning Prayer");
    center = [...center, again];
    await act(async () => {
      jest.setSystemTime(time(8, 1));
      recordNotifications([again]);
    });
    await settle();
    expect(await openBell()).toEqual([bellWith(1), true]);
    expect(rows()).toEqual(
      expect.arrayContaining([`r:hour-morning@${DAY}`, `r:${ROSARY.id}@${DAY}`]),
    );
    await closeBell();
    // Notification Center listing the old one again (it fired before the removal) brings back
    // nothing: the new ring stands, once.
    await act(async () => recordNotifications([came(morning, "Morning Prayer")]));
    await settle();
    expect(await openBell()).toEqual([bellWith(0), false]);
    expect(rows().filter((id) => id.startsWith("r:hour-morning"))).toHaveLength(1);
    await closeBell();
  });

  it("the same, the app closed when it rings again: the next look lists it", async () => {
    const { hours, morning } = MORNING_HOUR();
    useReminders.setState({ items: [...hours, ROSARY] });
    center = [came(morning, "Morning Prayer"), came(ROSARY)];
    await launch(os, time(7, 30));
    await act(async () => useHours.setState({ available: true }));
    await openPrayers();
    await removeOnCard(morning.id);
    const later = { ...morning, enabled: true, hour: 8, minute: 0 };
    await act(async () => useReminders.getState().save(later));
    await settle();
    center = [...center, came(later, "Morning Prayer")];
    await act(async () => {
      jest.setSystemTime(time(8, 5));
      await checkInbox();
    });
    await settle();
    expect(await openBell()).toEqual([bellWith(2), true]);
    expect(rows()).toEqual(
      expect.arrayContaining([`r:hour-morning@${DAY}`, `r:${ROSARY.id}@${DAY}`]),
    );
    await closeBell();
  });

  it("the readings removed after today's notice came, then turned on again the same day: today's old row stays out (round 4 inbox test gap 2)", async () => {
    useReminders.setState({
      items: [...hourReminders(), ROSARY],
      readings: { ...OFF, enabled: true },
    });
    center = [readingsCame(), came(ROSARY)];
    await launch(os, time(9));
    await openPrayers();
    await removeOnCard(READINGS_SESSION);
    expect(inCenter()).toEqual([`r:${ROSARY.id}`]);
    await act(async () => useReminders.getState().setReadings({ enabled: true }));
    await settle();
    expect(await openBell()).toEqual([bellWith(1), true]);
    expect(rows()).toEqual([`r:${ROSARY.id}@${DAY}`]);
    await closeBell();
  });

  it("an old notification of an Hour no longer chosen opens with Back and no Complete; chosen again, Complete is back (round 4 inbox test gap 3)", async () => {
    const { hours, morning } = MORNING_HOUR();
    useReminders.setState({ items: [...hours, ROSARY] });
    center = [came(morning, "Morning Prayer"), came(ROSARY)];
    await launch(os, time(7, 30));
    await act(async () => useHours.setState({ available: true }));
    await openPrayers();
    await removeOnCard(morning.id);
    await tap(reminderResponse(morning.id, "Morning Prayer", pathFor(morning), { kind: "hour" }));
    await settle(3000);
    expect(screen.queryByTestId("session-complete", hidden)).toBeNull();
    // Chosen again while its page is in front: Complete comes back.
    await act(async () => useReminders.getState().save({ ...morning, enabled: true }));
    await settle();
    expect(screen.getByTestId("session-complete")).toBeTruthy();
  });
});

describe.each(["ios", "android"] as const)("1.5 round 7 (lane polish) on %s", (os) => {
  beforeEach(() => Object.defineProperty(Platform, "OS", { value: os, configurable: true }));
  const HAIL_MARY_SAVED = {
    id: "hail-mary",
    type: "prayer" as const,
    slug: "hail-mary",
    title: "Hail Mary",
    savedAt: "2026-12-01T00:00:00.000Z",
  };
  const KEPT_WORDS = "This reminder was removed. “Hail Mary” stays in Saved.";

  it("Android final N2: a bell row's card under the fold lands with its own top edge a small margin under the bar, as other landings do, never flush under it", async () => {
    useReminders.setState({ items: [...hourReminders(), ROSARY, MOMENT] });
    center = [came(ROSARY), came(MOMENT, "A moment of prayer")];
    const places = windowPlaces(`praying-${MOMENT.id}-open`, 900);
    await launch(os, time(3, 10));
    await go("/my-content");
    await press("saved-prayers");
    await settle();
    await openBell();
    quiet();
    await press(`inbox-r:${MOMENT.id}@${DAY}`);
    await settle(1500);
    expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual([
      `focus:praying-${MOMENT.id}-open`,
    ]);
    // The card's stop stands inside its padding and rule: the card's edge is space.close under
    // the list's top (anchors.jumpTo's margin), so the stop is that and the inset under it.
    expect(places.belowTop()).toBe(space.close + space.card + 1);
    expect(CARD_STOP_INSET).toBe(space.card + 1);
    expect(places.inView()).toBe(true);
  });

  it("iOS final F6: removing one of two reminders of a prayer says that reminder went and the prayer stays; the last one's says the prayer went", async () => {
    useReminders.setState({ items: [...hourReminders(), MORNING, EVENING] });
    await act(async () => useFavorites.setState({ items: [HAIL_MARY_SAVED] }));
    await launch(os, time(9));
    await openPrayers();
    quiet();
    await removeOnCard(MORNING.id, "button", ONE_OF_TWO);
    expect(said()).toEqual([KEPT_WORDS]);
    quiet();
    await removeOnCard(EVENING.id);
    expect(said()).toEqual([removedWords("Hail Mary")]);
  });

  it("iOS final F6: the same in the reminder's editor (Edit › Remove)", async () => {
    useReminders.setState({ items: [...hourReminders(), MORNING, EVENING] });
    await act(async () => useFavorites.setState({ items: [HAIL_MARY_SAVED] }));
    await launch(os, time(9));
    await openPrayers();
    quiet();
    await removeInEditor(MORNING.id);
    expect(said()).toEqual([KEPT_WORDS]);
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["hail-mary"]);
    quiet();
    await removeInEditor(EVENING.id);
    expect(said()).toEqual([removedWords("Hail Mary")]);
  });

  it("round 8 (iOS nit-4, Android A6): one of two reminders: the card's action, its Remove and the editor's button say this reminder; the last one's say Prayers & Devotions", async () => {
    useReminders.setState({ items: [...hourReminders(), MORNING, EVENING] });
    await act(async () => useFavorites.setState({ items: [HAIL_MARY_SAVED] }));
    await launch(os, time(9));
    await openPrayers();
    const removeAction = (id: string) =>
      (
        screen.getByTestId(`praying-${id}-open`).props.accessibilityActions as {
          name: string;
          label: string;
        }[]
      ).find((a) => a.name === "remove")?.label;
    const removeLink = (id: string) =>
      screen.getByTestId(`praying-${id}-remove`, hidden).props.accessibilityLabel as string;
    for (const id of [MORNING.id, EVENING.id]) {
      expect(removeAction(id)).toBe("Remove this reminder");
      expect(removeLink(id)).toBe("Remove this reminder for Hail Mary");
    }
    await press(`praying-${MORNING.id}-edit`);
    await settle();
    expect(screen.getByTestId("reminder-delete")).toHaveProp(
      "accessibilityLabel",
      "Remove this reminder",
    );
    await act(async () => router.back());
    await settle(1500);
    quiet();
    await removeOnCard(MORNING.id, "action", ONE_OF_TWO);
    expect(said()).toEqual([KEPT_WORDS]);
    // The last one: the prayer goes with it, and the words say so again.
    expect(removeAction(EVENING.id)).toBe("Remove from Prayers & Devotions");
    expect(removeLink(EVENING.id)).toBe("Remove Hail Mary from Prayers & Devotions");
    await press(`praying-${EVENING.id}-edit`);
    await settle();
    expect(screen.getByTestId("reminder-delete")).toHaveProp(
      "accessibilityLabel",
      "Remove from Prayers & Devotions",
    );
    await act(async () => router.back());
    await settle(1500);
    await removeOnCard(EVENING.id);
    expect(useFavorites.getState().items).toEqual([]);
  });

  it("iOS final F6: a reminder added today after its time first comes tomorrow, and its card says so; one added before its time, or on an earlier day, is due today", async () => {
    const made = (h: number, m = 0) => `rem-${time(h, m).toString(36)}`;
    const late = prayer(made(9, 5), "hail-mary", "Hail Mary", 8);
    const early = prayer(made(7, 30), "memorare", "Memorare", 8);
    // Added yesterday at 9:00, after its time then: today it is due as any.
    const before = prayer(
      `rem-${(time(9) - 86_400_000).toString(36)}`,
      "litany-of-loreto",
      "Litany of Loreto",
      8,
    );
    useReminders.setState({ items: [...hourReminders(), late, early, before] });
    await launch(os, time(9, 10));
    await openPrayers();
    // What the card's one stop says: its name, then its state and lines (EntryCard's value).
    const label = (id: string) => {
      const { accessibilityLabel, accessibilityValue } = screen.getByTestId(`praying-${id}-open`)
        .props as { accessibilityLabel: string; accessibilityValue?: { text?: string } };
      return `${accessibilityLabel}. ${accessibilityValue?.text ?? ""}`;
    };
    expect(label(late.id)).toContain("Next: tomorrow at 8:00 AM");
    expect(label(late.id)).not.toContain("Due today");
    expect(label(early.id)).toContain("Due today at 8:00 AM");
    expect(label(before.id)).toContain("Due today at 8:00 AM");
  });
});

describe("what a removal leaves as it was (iPhone)", () => {
  it("the prayer days and the streak: never less because a reminder was removed", async () => {
    useReminders.setState({ items: [...hourReminders(), HAIL_MARY, ROSARY] });
    center = [came(HAIL_MARY), came(ROSARY)];
    await launch("ios", time(3, 10));
    await openPrayers();
    await press(`praying-${HAIL_MARY.id}-complete`);
    await press(`praying-${ROSARY.id}-complete`);
    await settle();
    const days = usePrayerDays.getState();
    expect(days.days).toEqual([DAY]);
    const streak = streakHere("test-member");
    expect(streak).toBe(1);
    await removeOnCard(HAIL_MARY.id);
    await removeInEditor(ROSARY.id);
    const after = usePrayerDays.getState();
    expect(after.days).toEqual(days.days);
    expect(after.pending).toEqual(days.pending);
    expect(after.marks).toEqual(days.marks);
    expect(streakHere("test-member")).toBe(streak);
  });

  it("a time moved is no removal: its notifications stay as they were", async () => {
    useReminders.setState({ items: [...hourReminders(), HAIL_MARY, ROSARY] });
    center = [came(HAIL_MARY), came(ROSARY)];
    await launch("ios", time(3, 10));
    await openPrayers();
    await press(`praying-${ROSARY.id}-complete`);
    await settle();
    // The Hail Mary moved to 4:00, as the editor's Save keeps it: the same reminder.
    await act(async () => useReminders.getState().save({ ...HAIL_MARY, hour: 4 }));
    await settle();
    // Its notification still to pray stays, in the bell and in Notification Center; the Rosary's,
    // prayed, stays out of both.
    expect(inCenter()).toEqual([`r:${HAIL_MARY.id}`]);
    expect(await openBell()).toEqual([bellWith(1), true]);
    expect(rows()).toEqual([`r:${HAIL_MARY.id}@${DAY}`]);
    await closeBell();
  });
});

describe("what an older build left (1.5 build 11 and before)", () => {
  it("the rows of reminders removed before leave the bell, and their notifications Notification Center at the next look", async () => {
    // Removed under 1.5 (11): their rows came back (finding 1), and their notifications stayed.
    useReminders.setState({ items: [...hourReminders(), ROSARY] });
    center = [came(HAIL_MARY), came(MEMORARE), came(ROSARY)];
    await launch("ios", time(3, 10));
    expect([bellSays(), dot()]).toEqual([bellWith(1), true]);
    expect(await openBell()).toEqual([bellWith(1), true]);
    expect(rows()).toEqual([`r:${ROSARY.id}@${DAY}`]);
    await closeBell();
    // The next look (each return to the app) lets theirs go, with no prayer prayed at all.
    await act(async () => checkInbox());
    expect(inCenter()).toEqual([`r:${ROSARY.id}`]);
  });
});

describe("the rule where the app is not drawn (src/inbox/visible.ts)", () => {
  const shown = { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true };
  const notShown = { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false };
  const several = (...rs: Reminder[]) => ({
    date: time(3),
    request: {
      identifier: "several:1:daily:180",
      content: { title: "t", data: { several: rs.map((r) => `r:${r.id}`).join(" ") } },
    },
  });

  it("one that comes while the app is open, of a reminder just removed: not shown; a notice for several waits only for the others", async () => {
    jest.useFakeTimers({ now: time(3) });
    useReminders.setState({ items: [...hourReminders(), ROSARY] });
    await expect(notificationBehavior(came(HAIL_MARY))).resolves.toMatchObject(notShown);
    await expect(notificationBehavior(came(ROSARY))).resolves.toMatchObject(shown);
    await expect(notificationBehavior(several(HAIL_MARY, ROSARY))).resolves.toMatchObject(shown);
    useCompletions.getState().complete(ROSARY.id, DAY, new Date(time(3, 5)));
    await expect(notificationBehavior(several(HAIL_MARY, ROSARY))).resolves.toMatchObject(notShown);
    // Anything that is not one of the app's reminders is shown, as before.
    await expect(notificationBehavior(several())).resolves.toMatchObject(shown);
    await expect(
      notificationBehavior({ request: { identifier: "other-app", content: {} } }),
    ).resolves.toMatchObject(shown);
  });

  it("while the phone has not said what the reminders are, none of them counts as removed", async () => {
    jest.useFakeTimers({ now: time(3, 10) });
    useReminders.setState({ items: [...hourReminders(), ROSARY] });
    center = [came(HAIL_MARY), came(ROSARY)];
    recordNotifications(center);
    const notYet = jest.spyOn(phone, "answered").mockReturnValue(false);
    try {
      const bellNow = await renderHook(() => useBellEntries());
      expect(bellNow.result.current.map((e) => e.id).sort()).toEqual(
        [`r:${HAIL_MARY.id}@${DAY}`, `r:${ROSARY.id}@${DAY}`].sort(),
      );
      await expect(notificationBehavior(came(HAIL_MARY))).resolves.toMatchObject(shown);
      await clearPrayed(center, time(3, 10));
      expect(dismissed()).toEqual([]);
    } finally {
      notYet.mockRestore();
    }
  });
});

it("one way out: every Remove of a reminder or of the readings goes through stopPrayingSession", () => {
  const root = path.join(__dirname, "..");
  const files = (dir: string): string[] =>
    fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
      const file = `${dir}/${e.name}`;
      return e.isDirectory() ? files(file) : /\.tsx?$/.test(file) ? [file] : [];
    });
  const code = [...files("src"), ...files("app")].map(
    (file) => [file, fs.readFileSync(path.join(root, file), "utf8")] as const,
  );
  const using = (pattern: RegExp) =>
    code
      .filter(([, text]) => pattern.test(text))
      .map(([file]) => file)
      .sort();
  expect(using(/\bstopPrayingSession\(/)).toEqual([
    "app/(tabs)/(explore,parish,content,profile)/reminders/edit.tsx",
    "src/inbox/session.ts",
    "src/mycontent/PrayingCard.tsx",
  ]);
  // What it does is done nowhere else: a reminder stopped, the readings no longer prayed, the
  // Prayed marks forgotten (signing out keeps its own way: src/account/door.ts).
  expect(using(/\bstopPraying\(/)).toEqual(["src/inbox/session.ts"]);
  expect(using(/setReadings\(\{\s*enabled:\s*false/)).toEqual(["src/inbox/session.ts"]);
  expect(using(/useCompletions\.getState\(\)\.forget\(/)).toEqual(["src/inbox/session.ts"]);
  expect(using(/useReminders(\.getState\(\)|\(\(s\) => s)\.remove\b/)).toEqual([]);
});
