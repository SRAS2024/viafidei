/**
 * 1.5, as the member meets it: the bell's red dot and its count say only what is still to pray,
 * its panel lists only that and says why it is empty (one stop for the screen reader, in each of
 * the 12 languages), "Mark as not prayed" brings an entry back, and a session's button reads
 * "Prayed" once Pray along has been prayed to its end on its page. Assertions are on the
 * accessibility tree.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { targetKey, usePlayer } from "@/audio";
import { useNowPrayingStore } from "@/audio/nowPraying";
import { Screen } from "@/components";
import { NotificationsPanel } from "@/explore/NotificationsPanel";
import { SUPPORTED_LOCALES, translate, type Locale } from "@/i18n";
import { isDone, useCompletions } from "@/inbox/completions";
import { startPrayedAlong } from "@/inbox/prayedAlong";
import { SessionCompleteButton } from "@/inbox/SessionComplete";
import { completeSession, undoSession } from "@/inbox/session";
import { useInbox, type InboxEntry } from "@/inbox/store";
import { weekdayOf, type Reminder, type Weekday } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";

const mockChrome = { tabAccessory: false };
jest.mock("@/shell/chrome", () => ({ useShellChrome: () => mockChrome }));
const mockRoute: { segments: string[]; params: Record<string, string> } = {
  segments: [],
  params: {},
};
const mockRouter = {
  push: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useSegments: () => mockRoute.segments,
    useLocalSearchParams: () => mockRoute.params,
    useRouter: () => mockRouter,
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const hidden = { includeHiddenElements: true } as const;

const entry = (reminderId: string): InboxEntry => ({
  id: `r:${reminderId}@${todayHere()}`,
  reminderId,
  kind: "rosary",
  title: `The Rosary (${reminderId})`,
  body: "It is time to pray.",
  url: "/guides/how-to-pray-the-rosary",
  firedAt: new Date().toISOString(),
});
const prayedToday = (...ids: string[]) =>
  useCompletions.setState({
    items: ids.map((id) => ({ id, date: todayHere(), at: new Date().toISOString() })),
  });
const rosary = (id: string, hour: number, repeat: Reminder["repeat"] = { kind: "daily" }) =>
  ({ id, kind: "rosary", enabled: true, hour, minute: 0, repeat }) satisfies Reminder;

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  mockRoute.segments = [];
  mockRoute.params = {};
  useSettings.setState({ locale: "en" });
  useInbox.setState({ entries: [], checkedAt: null });
  useCompletions.setState({ items: [] });
  // The bell's entries are of these two, in Saved (1.5 round 4: one removed takes its entries).
  useReminders.setState({ items: [rosary("am", 7), rosary("pm", 18)] });
  usePlayer.setState({ key: null, state: "idle", title: "" });
  useNowPrayingStore.setState({ onScreen: {}, origin: null });
});
afterEach(() => {
  usePlayer.setState({ key: null, state: "idle", title: "" });
  jest.restoreAllMocks();
});

describe("the bell on Explore's main page", () => {
  async function home() {
    mockRoute.segments = ["(tabs)", "(explore)"];
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Screen header="explore" home title="Explore" testID="home" />
      </SafeAreaProvider>,
    );
    await act(async () =>
      fireEvent(screen.getByTestId("app-bar").parent!, "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 91 } },
      }),
    );
  }
  const value = () =>
    screen.getByRole("button", { name: "Notifications" }).props.accessibilityValue?.text;

  it("its red dot and its count are what is still to pray; Mark as not prayed brings them back", async () => {
    useInbox.setState({ entries: [entry("am"), entry("pm")] });
    prayedToday("am");
    await home();
    expect(value()).toBe("collapsed, Unread: 1");
    expect(screen.getByTestId("header-bell-dot", hidden)).toBeTruthy();
    await act(async () => void completeSession("pm"));
    expect(value()).toBe("collapsed");
    expect(screen.queryByTestId("header-bell-dot", hidden)).toBeNull();
    await act(async () => undoSession("pm"));
    expect(value()).toBe("collapsed, Unread: 1");
    expect(screen.getByTestId("header-bell-dot", hidden)).toBeTruthy();
  });

  it("opened, it lists only the prayers still to pray", async () => {
    useInbox.setState({ entries: [entry("am"), entry("pm")] });
    prayedToday("am");
    await home();
    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByRole("link", { name: /^The Rosary \(pm\)\. / })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /^The Rosary \(am\)\. / })).toBeNull();
  });

  // 1.5 review (INBOX-2): what the panel did not show was not seen. "Mark as not prayed" brings
  // such a notice back unread: the red dot, the bell's "Unread: 1" and the row's "Unread".
  const readAt = (id: string) =>
    useInbox.getState().entries.find((e) => e.reminderId === id)!.readAt;
  const dot = () => Boolean(screen.queryByTestId("header-bell-dot", hidden));
  const bell = () => screen.getByRole("button", { name: "Notifications", ...hidden });

  it("prayed, then the bell opened (nothing to show) and closed: Mark as not prayed brings it back unread, with its dot", async () => {
    useInbox.setState({ entries: [entry("pm")] });
    await home();
    expect([value(), dot()]).toEqual(["collapsed, Unread: 1", true]);
    await act(async () => void completeSession("pm"));
    expect([value(), dot()]).toEqual(["collapsed", false]);
    await fireEvent.press(bell());
    expect(screen.getByTestId("notifications-empty")).toBeTruthy();
    await fireEvent.press(bell());
    expect(readAt("pm")).toBeUndefined();
    await act(async () => undoSession("pm"));
    expect([value(), dot()]).toEqual(["collapsed, Unread: 1", true]);
    await fireEvent.press(bell());
    expect(
      screen.getByRole("link", { name: /^The Rosary \(pm\)\. / }).props.accessibilityLabel,
    ).toMatch(/ Unread$/);
  });

  it("closed by Close, by a tap on an entry or by leaving the page: only what it showed is read", async () => {
    useInbox.setState({ entries: [entry("am"), entry("pm")] });
    prayedToday("am");
    await home();
    // Close.
    await fireEvent.press(bell());
    await fireEvent.press(screen.getByTestId("notifications-close"));
    expect([readAt("pm") !== undefined, readAt("am")]).toEqual([true, undefined]);
    expect([value(), dot()]).toEqual(["collapsed", false]);
    await act(async () => undoSession("am"));
    expect([value(), dot()]).toEqual(["collapsed, Unread: 1", true]);
    // A tap on the entry it showed.
    useInbox.setState({ entries: [entry("am"), entry("pm")] });
    prayedToday("pm");
    await fireEvent.press(bell());
    await fireEvent.press(screen.getByRole("link", { name: /^The Rosary \(am\)\. / }));
    expect([readAt("am") !== undefined, readAt("pm")]).toEqual([true, undefined]);
    await act(async () => undoSession("pm"));
    expect([value(), dot()]).toEqual(["collapsed, Unread: 1", true]);
    // The page left with the panel open.
    useInbox.setState({ entries: [entry("am"), entry("pm")] });
    prayedToday("am");
    await fireEvent.press(bell());
    await act(async () => void screen.unmount());
    expect([readAt("pm") !== undefined, readAt("am")]).toEqual([true, undefined]);
  });
});

describe("the bell's panel", () => {
  const show = () =>
    render(
      <NotificationsPanel open top={100} onClose={() => undefined} onOpenEntry={() => undefined} />,
    );
  const empty = () => screen.getByTestId("notifications-empty");

  it("a prayer prayed leaves it, and comes back when marked as not prayed", async () => {
    useInbox.setState({ entries: [entry("am"), entry("pm")] });
    prayedToday("am");
    await show();
    expect(screen.getByTestId(`inbox-${entry("pm").id}`)).toBeTruthy();
    expect(screen.queryByTestId(`inbox-${entry("am").id}`)).toBeNull();
    await act(async () => void completeSession("pm"));
    expect(screen.queryByTestId(`inbox-${entry("pm").id}`)).toBeNull();
    // Every one prayed: it says why there is nothing, as one stop for the screen reader.
    expect(empty().props.accessible).toBe(true);
    expect(empty().props.accessibilityLabel).toBe(
      "No notifications right now. Prayers marked as prayed disappear from this list.",
    );
    expect(screen.getByText("No notifications right now.")).toBeTruthy();
    expect(screen.getByText("Prayers marked as prayed disappear from this list.")).toBeTruthy();
    await act(async () => undoSession("pm"));
    expect(screen.getByTestId(`inbox-${entry("pm").id}`)).toBeTruthy();
    expect(screen.queryByTestId("notifications-empty")).toBeNull();
  });

  it("none came yet: it says so, as before", async () => {
    await show();
    expect(empty().props.accessibilityLabel).toBe(
      "No notifications yet. When a prayer you asked to be reminded of is due, it appears here.",
    );
  });

  it.each(SUPPORTED_LOCALES.map((l) => [l]))(
    "every one prayed, in %s: both sentences, read as one",
    async (locale: Locale) => {
      useSettings.setState({ locale });
      useInbox.setState({ entries: [entry("am")] });
      prayedToday("am");
      await show();
      const title = translate(locale, "inbox.nothingNow");
      const body = translate(locale, "inbox.prayedLeave");
      // Written in the language, as whole sentences, and not the words of "none came yet".
      for (const words of [title, body]) {
        expect(words.trim()).toBe(words);
        expect(words).toMatch(/[.。]$/);
      }
      if (locale !== "en") {
        expect(title).not.toBe(translate("en", "inbox.nothingNow"));
        expect(body).not.toBe(translate("en", "inbox.prayedLeave"));
      }
      expect(title).not.toBe(translate(locale, "inbox.empty"));
      expect(empty().props.accessibilityLabel).toBe(`${title} ${body}`);
      expect(screen.getByText(title)).toBeTruthy();
      expect(screen.getByText(body)).toBeTruthy();
    },
  );
});

describe("a session's button after Pray along (src/inbox/SessionComplete.tsx)", () => {
  it("prayed to its end on the page: it reads Prayed, and only this session is marked", async () => {
    // The page's session is a Rosary of another weekday: by the time of day alone, the Rosary
    // prayed now would be today's (r-day). Begun on the session's page, it is the session's.
    const other = ((weekdayOf(todayHere()) + 3) % 7) as Weekday;
    useReminders.setState({
      items: [rosary("r-day", 12), rosary("r-wk", 18, { kind: "weekly", weekday: other })],
    });
    startPrayedAlong();
    await render(<SessionCompleteButton reminderId="r-wk" />);
    const button = () => screen.getByTestId("session-complete");
    expect(button().props.accessibilityLabel).toBe("Complete");
    expect(button().props.accessibilityState).toEqual({ selected: false });
    const key = targetKey({ kind: "rosary", set: "joyful", chosen: "en" });
    await act(async () => {
      usePlayer.setState({ key, state: "preparing" });
      usePlayer.setState({ state: "playing" });
    });
    expect(button().props.accessibilityState).toEqual({ selected: false });
    await act(async () => usePlayer.setState({ state: "finished" }));
    expect(button().props.accessibilityLabel).toBe("Prayed today");
    expect(button().props.accessibilityState).toEqual({ selected: true });
    expect(button().props.accessibilityHint).toBe("Marks it as not prayed today.");
    const { items } = useCompletions.getState();
    expect(isDone(items, "r-wk", todayHere())).toBe(true);
    expect(isDone(items, "r-day", todayHere())).toBe(false);
    // Mark as not prayed, as after Complete.
    await fireEvent.press(button());
    expect(button().props.accessibilityState).toEqual({ selected: false });
    expect(isDone(useCompletions.getState().items, "r-wk", todayHere())).toBe(false);
  });
});
