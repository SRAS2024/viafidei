/**
 * Stream D (1.2, C1 and C2): My Content's accessibility tree (each card one stop: its name, then
 * today's state and schedule, with Complete, the reminder, Edit and Remove as its actions; the
 * drawn duplicates left out while a screen reader runs), what each action does and says, and the
 * Complete button of a prayer opened from a reminder.
 */
import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import { AccessibilityInfo, Alert, StyleSheet, Text, type AlertButton } from "react-native";

import { isDone, useCompletions } from "@/inbox/completions";
import { SessionCompleteButton } from "@/inbox/SessionComplete";
import { useInbox } from "@/inbox/store";
import { AFTER_REMOVAL_MS, neighbour } from "@/mycontent/removal";
import { useDownloads, type Download } from "@/offline/downloads";
import { signedInForTests } from "@/onboarding/gate";
import type { Reminder, Weekday } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { hourReminders, useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";

jest.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));
/** No page is served: My Content needs none (the Hours probe answers 404: not served). */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  const get = async () => {
    throw new ApiError("not_found", 404);
  };
  return {
    getApiClient: () => ({ cached: async () => null, get, store: async () => undefined }),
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

const APP = path.join(__dirname, "..", "app");

const HAIL_MARY: Reminder = {
  id: "rem-1",
  kind: "prayer",
  enabled: true,
  hour: 7,
  minute: 0,
  repeat: { kind: "daily" },
  prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
};
/** Tomorrow's weekday, kept without a notification. */
const ROSARY: Reminder = {
  id: "rem-2",
  kind: "rosary",
  enabled: true,
  notify: false,
  hour: 20,
  minute: 0,
  repeat: { kind: "weekly", weekday: ((new Date().getDay() + 1) % 7) as Weekday },
};
const ANGELUS: Download = {
  type: "prayer",
  slug: "angelus",
  title: "Angelus",
  savedAt: "2026-12-01T00:00:00Z",
  bytes: 125_000,
  clips: [],
  complete: true,
  voice: "female",
};

let say: jest.SpyInstance;
beforeEach(async () => {
  say = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  jest.mocked(Haptics.notificationAsync).mockClear();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: null, church: "roman" });
    useAccount.setState({ user: null, syncedUserId: null });
    useCompletions.setState({ items: [] });
    useInbox.setState({ entries: [] });
    useReminders.setState({
      items: [...hourReminders(), HAIL_MARY, ROSARY],
      readings: { enabled: false, days: [], church: null, unavailable: false },
    });
    useFavorites.setState({
      items: [
        {
          id: "s1",
          type: "saint",
          slug: "saint-agnes",
          title: "Saint Agnes",
          savedAt: "2026-12-02",
        },
        { id: "p1", type: "prayer", slug: "memorare", title: "Memorare", savedAt: "2026-12-01" },
      ],
    });
    useDownloads.setState({ items: [ANGELUS], busy: [] });
    // 1.2's sign-in wall: My Content is the signed-in app's (signed out: the landing).
    signedInForTests();
  });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => {
    useReminders.setState({
      items: hourReminders(),
      readings: { enabled: false, days: [], church: null, unavailable: false },
    });
    useFavorites.setState({ items: [] });
    useDownloads.setState({ items: [], busy: [] });
    useCompletions.setState({ items: [] });
  });
});

const said = () => say.mock.calls.map((c) => c[0] as string);

/** Opens the My Content tab as its tab bar does (from the Explore main page). */
async function openMyContent() {
  await renderRouter(APP, { initialUrl: "/" });
  await act(async () => router.navigate("/my-content"));
}

describe("My Content", () => {
  it("Praying, Saved and Downloaded: each card is one stop with its actions", async () => {
    await openMyContent();
    expect(await screen.findByTestId("screen-my-content")).toBeTruthy();
    for (const part of ["Praying", "Saved", "Downloaded"]) {
      expect(screen.getByRole("header", { name: part })).toBeTruthy();
    }
    // The order of the day: Hail Mary (7:00) before the Rosary (20:00).
    const hail = screen.getByRole("link", { name: "Hail Mary" });
    expect(hail.props.accessibilityValue.text).toMatch(
      /^Due today at 7:00\sAM\. Daily at 7:00\sAM$/,
    );
    expect(hail.props.accessibilityHint).toBe("Opens it to pray.");
    expect(hail.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
      "Mark as prayed",
      "Turn reminder off",
      "Edit reminder",
      "Remove from Praying",
    ]);
    const rosary = screen.getByRole("link", { name: "The Rosary" });
    expect(rosary.props.accessibilityValue.text).toMatch(/^Next: .+\. .+\. Reminder off$/);
    expect(rosary.props.accessibilityActions[1].label).toBe("Turn reminder on");
    expect(screen.getByRole("switch", { name: "Reminder for Hail Mary" }).props.value).toBe(true);
    expect(screen.getByRole("switch", { name: "Reminder for The Rosary" }).props.value).toBe(false);
    expect(screen.getByRole("button", { name: "Add a prayer" }).props.accessibilityHint).toBe(
      "Choose a prayer, an Hour, the Rosary or the Chaplet, and when to pray it.",
    );
    // Saved: newest first, the kind under each name (left off where the name says it).
    const agnes = screen.getByRole("link", { name: "Saint Agnes" });
    expect(agnes.props.accessibilityValue?.text).toBeUndefined();
    expect(screen.getByRole("link", { name: "Memorare" }).props.accessibilityValue.text).toBe(
      "Prayer",
    );
    expect(screen.getByRole("button", { name: "All your favorites (2)" })).toBeTruthy();
    // Downloaded: the total, the card, Update and Remove.
    expect(screen.getByTestId("downloaded-total")).toHaveTextContent(
      /^1 downloaded, 125 KB in all$/,
    );
    expect(screen.getByRole("link", { name: "Angelus" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Update Angelus" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove Angelus" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "All downloads (1)" })).toBeTruthy();
  });

  it("a novena and a devotion prayed each day say what they are and open their own page (1.2)", async () => {
    const daily = { enabled: true, minute: 0, repeat: { kind: "daily" as const } };
    await act(async () =>
      useReminders.setState({
        items: [
          ...hourReminders(),
          {
            ...daily,
            id: "rem-dev",
            kind: "prayer",
            hour: 9,
            prayer: { type: "devotion", slug: "first-saturdays", title: "First Saturdays" },
          },
          {
            ...daily,
            id: "rem-nov",
            kind: "prayer",
            hour: 6,
            prayer: { type: "novena", slug: "divine-mercy-novena", title: "Divine Mercy Novena" },
          },
        ],
      }),
    );
    const r = await renderRouter(APP, { initialUrl: "/" });
    await act(async () => router.navigate("/my-content"));
    const devotion = await screen.findByRole("link", { name: "First Saturdays" });
    expect(devotion.props.accessibilityValue.text).toMatch(
      /^Due today at 9:00\sAM\. Devotion\. Daily at 9:00\sAM$/,
    );
    // Its name already says it is a novena: no line repeats it.
    expect(
      screen.getByRole("link", { name: "Divine Mercy Novena" }).props.accessibilityValue.text,
    ).toMatch(/^Due today at 6:00\sAM\. Daily at 6:00\sAM$/);
    await fireEvent.press(devotion);
    await waitFor(() => expect(r.getPathname()).toBe("/devotions/first-saturdays"));
    expect(r.getSearchParams()).toMatchObject({ session: "rem-dev", title: "First Saturdays" });
  });

  it("a novena's card says when its nine days end, then that they ended (F47)", async () => {
    const today = todayHere();
    const plus = (n: number) => {
      const [y, m, d] = today.split("-").map(Number) as [number, number, number];
      const u = new Date(Date.UTC(y, m - 1, d + n));
      return u.toISOString().slice(0, 10);
    };
    const monthDay = (date: string) =>
      new Intl.DateTimeFormat("en", { month: "long", day: "numeric", timeZone: "UTC" }).format(
        new Date(`${date}T12:00:00Z`),
      );
    const novena = (id: string, title: string, until: string): Reminder => ({
      id,
      kind: "prayer",
      enabled: true,
      hour: 6,
      minute: 0,
      repeat: { kind: "daily" },
      until,
      prayer: { type: "novena", slug: id, title },
    });
    await act(async () =>
      useReminders.setState({
        items: [
          ...hourReminders(),
          novena("st-jude-novena", "Novena to St. Jude", plus(8)),
          novena("novena-of-grace", "Novena of Grace", plus(-1)),
        ],
      }),
    );
    await openMyContent();
    const running = await screen.findByRole("link", { name: "Novena to St. Jude" });
    expect(running.props.accessibilityValue.text).toMatch(
      new RegExp(
        `^Due today at 6:00\\sAM\\. Daily at 6:00\\sAM\\. Nine days, until ${monthDay(plus(8))}$`,
      ),
    );
    expect(
      screen.getByRole("link", { name: "Novena of Grace" }).props.accessibilityValue.text,
    ).toMatch(new RegExp(`^Its nine days ended on ${monthDay(plus(-1))}\\. Daily at 6:00\\sAM$`));
  });

  it("the readings' card says the week kept on this device, or that the Church has none yet (F50)", async () => {
    const days = Array.from({ length: 7 }, (_, i) => ({
      date: `2026-12-${String(6 + i).padStart(2, "0")}`,
      celebration: null,
    }));
    await act(async () =>
      useReminders.setState({
        items: hourReminders(),
        readings: { enabled: true, days, church: null, unavailable: false },
      }),
    );
    await openMyContent();
    const card = await screen.findByRole("link", { name: "Today's readings" });
    expect(card.props.accessibilityValue.text).toMatch(
      /\. Readings saved on this device for 7 days\.$/,
    );
    await act(async () =>
      useReminders.setState({
        readings: { enabled: true, days: [], church: null, unavailable: true },
      }),
    );
    expect(
      screen.getByRole("link", { name: "Today's readings" }).props.accessibilityValue.text,
    ).toMatch(/\. The daily readings are not available for this Church yet\.$/);
  });

  it("Mark as prayed from the card's actions: recorded, felt and said; then Mark as not prayed", async () => {
    await openMyContent();
    const hail = await screen.findByRole("link", { name: "Hail Mary" });
    await act(async () =>
      fireEvent(hail, "accessibilityAction", { nativeEvent: { actionName: "complete" } }),
    );
    expect(isDone(useCompletions.getState().items, "rem-1", todayHere())).toBe(true);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    expect(said()).toContain("Hail Mary marked as prayed today.");
    const done = screen.getByRole("link", { name: "Hail Mary" });
    expect(done.props.accessibilityValue.text).toMatch(/^Prayed today\. /);
    expect(done.props.accessibilityActions[0].label).toBe("Mark as not prayed");
    // The drawn box says it too, and takes it off again.
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Mark Hail Mary as not prayed today" })),
    );
    expect(isDone(useCompletions.getState().items, "rem-1", todayHere())).toBe(false);
    expect(said()).toContain("Hail Mary marked as not prayed today.");
    expect(screen.getByRole("button", { name: "Mark Hail Mary as prayed today" })).toBeTruthy();
  });

  it("the reminder switch: off keeps the prayer in Praying; on asks for notifications first", async () => {
    await openMyContent();
    const sw = await screen.findByRole("switch", { name: "Reminder for Hail Mary" });
    await act(async () => fireEvent(sw, "valueChange", false));
    expect(useReminders.getState().items.find((r) => r.id === "rem-1")).toMatchObject({
      enabled: true,
      notify: false,
    });
    expect(said()).toContain("Reminder off for Hail Mary. It stays in Praying.");
    expect(screen.getByRole("link", { name: "Hail Mary" })).toBeTruthy();
    const rosary = screen.getByRole("link", { name: "The Rosary" });
    await act(async () =>
      fireEvent(rosary, "accessibilityAction", { nativeEvent: { actionName: "reminderOn" } }),
    );
    await waitFor(() =>
      expect(useReminders.getState().items.find((r) => r.id === "rem-2")?.notify).toBeUndefined(),
    );
    expect(said()).toContain("Reminder on for The Rosary.");
  });

  it("Remove asks first, then takes the prayer and its marks out of Praying", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await act(async () => useCompletions.getState().complete("rem-1", todayHere()));
    await openMyContent();
    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Remove Hail Mary from Praying" })),
    );
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, body, buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
    expect(title).toBe("Remove from Praying?");
    expect(body).toBe(
      "“Hail Mary” and its reminder will be removed. Your favorites and downloads stay.",
    );
    expect(useReminders.getState().items.some((r) => r.id === "rem-1")).toBe(true);
    await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
    expect(useReminders.getState().items.some((r) => r.id === "rem-1")).toBe(false);
    expect(useCompletions.getState().items).toEqual([]);
    await act(async () => jest.advanceTimersByTime(AFTER_REMOVAL_MS));
    expect(said()).toContain("Hail Mary was removed from Praying.");
    expect(screen.queryByRole("link", { name: "Hail Mary" })).toBeNull();
  });

  describe("after a Remove the screen reader is never left on a card that is gone", () => {
    /** The cursor's moves and what is said, in order (a node by its test ID). */
    const track = () => {
      const log: string[] = [];
      jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (type === "focus" && id) log.push(`focus:${id}`);
      });
      say.mockImplementation((text: string) => void log.push(`said:${text}`));
      return log;
    };
    /** The page has settled (its title has had the cursor). */
    const settle = () => act(async () => jest.advanceTimersByTime(1000));
    const cards = (prefix: string) =>
      screen.getAllByTestId(new RegExp(`^${prefix}-.+-open$`)).map((n) => n.props.testID as string);

    it("the next card of its part, or the one before it; then what happened is said", async () => {
      expect(neighbour(["a", "b", "c"], "b")).toBe("c");
      expect(neighbour(["a", "b", "c"], "c")).toBe("b");
      expect(neighbour(["a"], "a")).toBeNull();
      expect(neighbour(["a"], "x")).toBeNull();
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      await openMyContent();
      await screen.findByRole("link", { name: "Hail Mary" });
      const order = cards("praying");
      const at = order.indexOf("praying-rem-1-open");
      const expected = order[at + 1] ?? order[at - 1];
      expect(expected).toBeDefined();
      await settle();
      const log = track();
      await act(async () =>
        fireEvent(screen.getByRole("link", { name: "Hail Mary" }), "accessibilityAction", {
          nativeEvent: { actionName: "remove" },
        }),
      );
      const [, , buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
      await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
      // The question closes first; then the cursor moves, then the removal is said.
      expect(log).toEqual([]);
      await act(async () => jest.advanceTimersByTime(AFTER_REMOVAL_MS));
      expect(log).toEqual([`focus:${expected}`, "said:Hail Mary was removed from Praying."]);
    });

    it("a favorite: the next favorite; the part's last card: the part's heading", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      await openMyContent();
      await screen.findByRole("link", { name: "Saint Agnes" });
      expect(cards("favorite")).toEqual([
        "favorite-saint-saint-agnes-open",
        "favorite-prayer-memorare-open",
      ]);
      await settle();
      const log = track();
      await act(async () =>
        fireEvent.press(screen.getByRole("button", { name: "Remove Saint Agnes from favorites" })),
      );
      const [, , buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
      await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
      await act(async () => jest.advanceTimersByTime(AFTER_REMOVAL_MS));
      expect(log).toEqual([
        "focus:favorite-prayer-memorare-open",
        "said:Saint Agnes was removed from your favorites.",
      ]);
      // The only download goes: the cursor goes to Downloaded's heading.
      log.length = 0;
      await act(async () =>
        fireEvent.press(screen.getByRole("button", { name: "Remove Angelus" })),
      );
      await act(async () => jest.advanceTimersByTime(AFTER_REMOVAL_MS));
      expect(log).toEqual([
        "focus:anchor-downloaded",
        "said:Angelus was removed from this device.",
      ]);
      expect(screen.getByTestId("downloaded-empty")).toBeTruthy();
    });
  });

  it("while a screen reader runs, the drawn boxes and switches are left out (the card's actions do them)", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    await openMyContent();
    expect(await screen.findByRole("link", { name: "Hail Mary" })).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole("switch", { name: "Reminder for Hail Mary" })).toBeNull(),
    );
    expect(screen.queryByRole("button", { name: "Mark Hail Mary as prayed today" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove Saint Agnes from favorites" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Update Angelus" })).toBeNull();
    // What stays: the cards, Add a prayer and the whole lists.
    expect(screen.getByRole("link", { name: "Angelus" }).props.accessibilityActions).toHaveLength(
      2,
    );
    expect(screen.getByRole("button", { name: "Add a prayer" })).toBeTruthy();
  });

  it("empty, each part says what to do; Add a prayer opens the editor", async () => {
    await act(async () => {
      useReminders.setState({ items: hourReminders() });
      useFavorites.setState({ items: [] });
      useDownloads.setState({ items: [], busy: [] });
    });
    await openMyContent();
    expect(await screen.findByTestId("praying-empty")).toBeTruthy();
    expect(screen.getByTestId("saved-empty")).toBeTruthy();
    expect(screen.getByTestId("downloaded-empty")).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Add a prayer" })));
    expect(await screen.findByTestId("screen-reminder-edit")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "The Rosary" })).toBeTruthy();
    expect(
      screen.getByRole("switch", {
        name: "Remind me, A notification at this time. Off, the prayer stays in Praying.",
      }).props.accessibilityState,
    ).toMatchObject({ checked: true });
  });
});

describe("the reminder editor and a novena's nine days (F47)", () => {
  it("a novena newly chosen in the editor is prayed for nine days; another prayer never ends", async () => {
    jest.spyOn(Notifications, "getPermissionsAsync").mockResolvedValue({
      granted: true,
      status: "granted",
    } as never);
    await act(async () => {
      useReminders.setState({ items: hourReminders() });
      useFavorites.setState({
        items: [
          {
            id: "divine-mercy-novena",
            type: "novena",
            slug: "divine-mercy-novena",
            title: "Divine Mercy Novena",
            savedAt: "2026-12-01",
          },
          {
            id: "memorare",
            type: "prayer",
            slug: "memorare",
            title: "Memorare",
            savedAt: "2026-12-01",
          },
        ],
      });
    });
    await openMyContent();
    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Add a prayer" })),
    );
    await screen.findByTestId("screen-reminder-edit");
    await act(async () => fireEvent.press(screen.getByTestId("kind-prayer")));
    await act(async () =>
      fireEvent.press(screen.getByRole("radio", { name: "Divine Mercy Novena" })),
    );
    await act(async () => fireEvent.press(screen.getByTestId("reminder-save")));
    const today = todayHere();
    const [y, m, d] = today.split("-").map(Number) as [number, number, number];
    const ninth = new Date(Date.UTC(y, m - 1, d + 8)).toISOString().slice(0, 10);
    await waitFor(() =>
      expect(useReminders.getState().items.filter((r) => r.kind === "prayer")).toEqual([
        expect.objectContaining({
          until: ninth,
          prayer: { type: "novena", slug: "divine-mercy-novena", title: "Divine Mercy Novena" },
        }),
      ]),
    );
  });

  it("choosing a prayer, the editor finds one among the prayers, novenas or devotions (each prays daily)", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    await act(async () => router.navigate("/my-content"));
    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Add a prayer" })),
    );
    await screen.findByTestId("screen-reminder-edit");
    await act(async () => fireEvent.press(screen.getByTestId("kind-prayer")));
    const finds = within(screen.getByTestId("reminder-find"))
      .getAllByRole("button")
      .map((b) => b.props.accessibilityLabel as string);
    expect(finds).toEqual(["Find a prayer", "Find a novena", "Find a devotion"]);
    // The owner's own example, Liturgy of the Hours, is a devotion.
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Find a devotion" })));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/devotions"));
  });
});

describe("Complete (a prayer opened from its reminder)", () => {
  const routes = {
    _layout: () => <Stack />,
    "my-content": () => <Text>My Content page</Text>,
    prayer: () => <SessionCompleteButton reminderId="rem-1" />,
  };

  it("marks it prayed today, with the success haptic, goes back and says so there", async () => {
    // Its notification still in Notification Center goes (the shared expo-notifications mock);
    // another prayer's stays.
    jest
      .mocked(Notifications.getPresentedNotificationsAsync)
      .mockResolvedValueOnce([
        { request: { identifier: "r:rem-1" } },
        { request: { identifier: "r:rem-2" } },
      ] as never);
    jest.mocked(Notifications.dismissNotificationAsync).mockClear();
    await renderRouter(routes, { initialUrl: "/my-content" });
    await act(async () => router.push("/prayer"));
    const button = await screen.findByRole("button", { name: "Complete" });
    expect(button.props.accessibilityHint).toBe("Marks this prayer as prayed today and goes back.");
    expect(button.props.accessibilityState).toMatchObject({ selected: false });
    // The website's 3-pt control corner, as every 1.2 control (F49).
    expect(StyleSheet.flatten(button.props.style).borderRadius).toBe(3);
    await act(async () => fireEvent.press(button));
    expect(isDone(useCompletions.getState().items, "rem-1", todayHere())).toBe(true);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    expect(await screen.findByText("My Content page")).toBeTruthy();
    expect(screen).toHavePathname("/my-content");
    await waitFor(() => expect(said()).toContain("Marked as prayed."), { timeout: 3000 });
    expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith("r:rem-1");
    expect(Notifications.dismissNotificationAsync).not.toHaveBeenCalledWith("r:rem-2");
  });

  it("once prayed it reads Prayed (selected); pressed, the mark comes off and the page stays", async () => {
    await act(async () => useCompletions.getState().complete("rem-1", todayHere()));
    await renderRouter(routes, { initialUrl: "/my-content" });
    await act(async () => router.push("/prayer"));
    const button = await screen.findByRole("button", { name: "Prayed today" });
    expect(button).toHaveTextContent(/^Prayed$/i);
    expect(button.props.accessibilityState).toMatchObject({ selected: true });
    await act(async () => fireEvent.press(button));
    expect(isDone(useCompletions.getState().items, "rem-1", todayHere())).toBe(false);
    expect(screen).toHavePathname("/prayer");
    expect(said()).toContain("Marked as not prayed.");
    expect(screen.getByRole("button", { name: "Complete" })).toBeTruthy();
  });

  it("opened straight from the notification (nothing under it), it goes to My Content", async () => {
    await renderRouter(routes, { initialUrl: "/prayer" });
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Complete" })));
    expect(await screen.findByText("My Content page")).toBeTruthy();
  });
});
