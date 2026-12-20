/**
 * 1.5 round 5, lane bell: the bell's panel in the page's column beside the iPad sidebar and the
 * Android rail (iPad F1, tablet F5); saved cards named in the language the app is read in now, as
 * soon as it changes, offline too where the page is kept (Pixel r2 F-stale-language-titles); and
 * whole targets for the session page's Complete and the praying card's switch (tablet F7, F9).
 * Assertions are on the accessibility tree and the drawn styles.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, Dimensions, Platform, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { Screen } from "@/components";
import { translate } from "@/i18n";
import { cardHref, inboxHref, openInboxEntry } from "@/inbox/open";
import { SessionCompleteButton } from "@/inbox/SessionComplete";
import { useInbox, type InboxEntry } from "@/inbox/store";
import { FavoriteCard } from "@/mycontent/cards";
import { PrayingCard } from "@/mycontent/PrayingCard";
import { prayingList } from "@/mycontent/praying";
import { resetItemTitlesForTests } from "@/mycontent/titles";
import { useConnection } from "@/offline/network";
import type { Reminder } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { useFavorites, type Favorite } from "@/store/favorites";
import { hourReminders, useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { ThemeProvider } from "@/theme";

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

/** Each page as the website serves it in each language (title and subtitle). */
const mockPages: Record<string, Record<string, { title: string; subtitle?: string }>> = {
  "/items/prayer/hail-mary": {
    en: { title: "Hail Mary", subtitle: "Marian prayer · Latin text" },
    de: { title: "Gegrüßet seist du, Maria", subtitle: "Mariengebet · lateinischer Text" },
    vi: { title: "Kinh Kính Mừng", subtitle: "Kinh Đức Mẹ · bản tiếng Latinh" },
  },
};
/** What this phone has kept of each page, by language (the keeper's copies). */
const mockKept = new Set<string>();
const mockNet = { online: true };
const mockLang = () => jest.requireActual("@/store/settings").useSettings.getState().locale ?? "en";
const mockPage = (path: string, lang: string) => {
  const words = mockPages[path]?.[lang];
  if (!words) return null;
  const [, , type, slug] = path.split("/");
  return {
    type,
    slug,
    ...words,
    language: { requested: lang, shown: lang, machineTranslated: false },
    body: { kind: "prayer" },
  };
};
const mockClient = {
  cached: jest.fn(async (path: string) =>
    mockKept.has(`${mockLang()}|${path}`) ? mockPage(path, mockLang()) : null,
  ),
  get: jest.fn(async (path: string) => {
    if (!mockNet.online) {
      const { ApiError: Offline } = jest.requireActual("@/api/errors");
      throw new Offline("offline", 0);
    }
    const data = mockPage(path, mockLang());
    if (!data) {
      const { ApiError: Missing } = jest.requireActual("@/api/errors");
      throw new Missing("not_found", 404);
    }
    return { data, source: "network", stale: false };
  }),
};
jest.mock("@/api/index", () => ({
  ...jest.requireActual("@/api/index"),
  getApiClient: () => mockClient,
}));

const PHONE = {
  frame: { x: 0, y: 0, width: 402, height: 874 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
/** Drawn as the app draws it: the safe area and the theme of the system it runs on. */
const drawn = (el: React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={PHONE}>
      <ThemeProvider>{el}</ThemeProvider>
    </SafeAreaProvider>,
  );

const flat = (s: unknown) => StyleSheet.flatten(s as never) ?? {};
const was = Platform.OS;
const setOs = (os: string) =>
  Object.defineProperty(Platform, "OS", { value: os, configurable: true });

afterEach(() => {
  setOs(was);
  jest.restoreAllMocks();
});

describe("the bell's panel stands in the page's column (iPad F1, tablet F5)", () => {
  const entry: InboxEntry = {
    id: "n1",
    kind: "prayer",
    title: "Hail Mary",
    body: "Time to pray.",
    url: "/prayers/hail-mary",
    firedAt: new Date().toISOString(),
  };

  /**
   * Explore's main page on a window `width` wide, its sides covered by `insets` (the iPad sidebar is
   * the left inset), the screen itself `screenWidth` wide (beside the Android rail), the bell open.
   */
  async function bellOpen(
    os: "ios" | "android",
    width: number,
    screenWidth: number,
    insets: { left: number; right: number },
  ) {
    setOs(os);
    const window = { width, height: 1000, scale: 2, fontScale: 1 };
    await act(async () => Dimensions.set({ window, screen: window }));
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    mockRoute.segments = ["(tabs)", "(explore)"];
    await act(async () => useInbox.setState({ entries: [entry] }));
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width, height: 1000 },
          insets: { top: 24, bottom: 20, ...insets },
        }}
      >
        <Screen header="explore" home title="Explore" testID="home" />
      </SafeAreaProvider>,
    );
    await act(async () =>
      fireEvent(screen.getByTestId("home"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: screenWidth, height: 1000 } },
      }),
    );
    await act(async () =>
      fireEvent(screen.getByTestId("app-bar").parent!, "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: screenWidth, height: 91 } },
      }),
    );
    await fireEvent.press(screen.getByRole("button", { name: /^Notifications/ }));
    return screenWidth;
  }

  /**
   * Where the panel's words stand: the first box around its heading that is placed (a width or a
   * left margin); with none, the whole screen, from its left edge.
   */
  function panelFrame(screenWidth: number): { width: number; marginLeft: number } {
    const panel = screen.getByTestId("notifications-panel");
    let n = screen.getByRole("header", { name: "Notifications" }).parent;
    while (n && n !== panel) {
      const st = flat(n.props.style) as { width?: number; marginLeft?: number };
      if (typeof st.width === "number") return { width: st.width, marginLeft: st.marginLeft ?? 0 };
      n = n.parent;
    }
    return { width: screenWidth, marginLeft: 0 };
  }
  /** Whether the panel draws a hairline at its sides (narrower than the screen). */
  const edged = () => {
    const column = screen.queryByTestId("notifications-column");
    const panel = column?.children[0] as { props: { style: unknown } } | undefined;
    return panel ? flat(panel.props.style).borderLeftWidth === 1 : false;
  };

  it("iPad in landscape: right of the 280 pt sidebar, a reading column wide, centred in what is left; its heading and rows are in reach of touch", async () => {
    const w = await bellOpen("ios", 1376, 1376, { left: 280, right: 0 });
    // 1376 - 280 = 1096 pt left; the 736 pt column centred in it.
    expect(panelFrame(w)).toEqual({ width: 736, marginLeft: 280 + 180 });
    expect(edged()).toBe(true);
    expect(screen.getByRole("link", { name: /^Hail Mary\. Time to pray\./ })).toBeTruthy();
  });

  it("iPad in portrait and in a half-width window: the page's column, never the whole width", async () => {
    let w = await bellOpen("ios", 1032, 1032, { left: 0, right: 0 });
    expect(panelFrame(w)).toEqual({ width: 736, marginLeft: 148 });
    w = await bellOpen("ios", 678, 678, { left: 0, right: 0 });
    expect(panelFrame(w)).toEqual({ width: 678, marginLeft: 0 });
  });

  it("the Android tablet beside the rail: a reading column centred on the screen beside it (a row's chevron is no longer 1,000 dp from its words)", async () => {
    const w = await bellOpen("android", 1280, 1280 - 96, { left: 0, right: 0 });
    expect(panelFrame(w)).toEqual({ width: 736, marginLeft: 224 });
    expect(edged()).toBe(true);
  });

  it("phones held upright are as before: the whole width, no side lines", async () => {
    let w = await bellOpen("ios", 402, 402, { left: 0, right: 0 });
    expect(panelFrame(w)).toEqual({ width: 402, marginLeft: 0 });
    expect(edged()).toBe(false);
    w = await bellOpen("android", 411, 411, { left: 0, right: 0 });
    expect(panelFrame(w)).toEqual({ width: 411, marginLeft: 0 });
    expect(edged()).toBe(false);
  });
});

describe("saved cards follow the app's language (Pixel r2 F-stale-language-titles)", () => {
  const HAIL: Favorite = {
    id: "hail-mary",
    type: "prayer",
    slug: "hail-mary",
    title: "Hail Mary",
    subtitle: "Marian prayer · Latin text",
    savedAt: "2026-12-01T00:00:00.000Z",
  };
  const PRAYED: Reminder = {
    id: "rem-hail",
    kind: "prayer",
    enabled: true,
    hour: 7,
    minute: 0,
    repeat: { kind: "daily" },
    prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
  };
  const OFF = { enabled: false, days: [], church: null, unavailable: false };

  beforeEach(async () => {
    jest.useFakeTimers();
    resetItemTitlesForTests();
    mockKept.clear();
    mockNet.online = true;
    mockClient.cached.mockClear();
    mockClient.get.mockClear();
    await act(async () => {
      useSettings.setState({ locale: "en" });
      useConnection.setState({ offline: false });
      useFavorites.setState({ items: [HAIL], pending: [], synced: [] });
      useReminders.setState({ items: [...hourReminders(), PRAYED], readings: OFF });
    });
  });
  afterEach(async () => {
    await act(async () => {
      useSettings.setState({ locale: null });
      useConnection.setState({ offline: false });
      useFavorites.setState({ items: [], pending: [], synced: [] });
      useReminders.setState({ items: hourReminders(), readings: OFF });
    });
    jest.useRealTimers();
  });

  const speak = async (locale: "en" | "de" | "vi") => {
    await act(async () => useSettings.setState({ locale }));
    await act(async () => jest.advanceTimersByTimeAsync(10));
  };
  const card = () => screen.getByTestId("favorite-prayer-hail-mary");
  const titleOn = () => within(card()).getByTestId("favorite-prayer-hail-mary-open");
  const removeLabel = () =>
    screen.getByTestId("favorite-remove-prayer-hail-mary").props.accessibilityLabel as string;

  async function drawCards() {
    const item = prayingList([PRAYED], OFF, todayHere())[0]!;
    await drawn(
      <>
        <FavoriteCard f={HAIL} />
        <PrayingCard item={item} title="Hail Mary" today={todayHere()} favorite={HAIL} />
      </>,
    );
    await act(async () => jest.advanceTimersByTimeAsync(10));
  }

  it("online: German, then Vietnamese, at once, on the cards, their Remove and the reminder's card; English again too; nothing saved is lost", async () => {
    await drawCards();
    expect(titleOn().props.accessibilityLabel).toBe("Hail Mary");
    await speak("de");
    expect(titleOn().props.accessibilityLabel).toBe("Gegrüßet seist du, Maria");
    expect(within(card()).getByText("Gegrüßet seist du, Maria")).toBeTruthy();
    expect(removeLabel()).toBe(
      translate("de", "favorites.removeNamed", { title: "Gegrüßet seist du, Maria" }),
    );
    expect(screen.getByTestId("praying-rem-hail-open").props.accessibilityLabel).toBe(
      "Gegrüßet seist du, Maria",
    );
    await speak("vi");
    expect(titleOn().props.accessibilityLabel).toBe("Kinh Kính Mừng");
    expect(removeLabel()).toBe(
      translate("vi", "favorites.removeNamed", { title: "Kinh Kính Mừng" }),
    );
    expect(removeLabel()).not.toMatch(/Gegrüßet|Hail Mary/);
    expect(screen.getByTestId("praying-rem-hail-reminder").props.accessibilityLabel).toBe(
      translate("vi", "myContent.reminderFor", { title: "Kinh Kính Mừng" }),
    );
    await speak("en");
    expect(titleOn().props.accessibilityLabel).toBe("Hail Mary");
    // What is saved is as it was: the favorite, its words, the reminder.
    expect(useFavorites.getState().items).toEqual([HAIL]);
    expect(useReminders.getState().items.find((r) => r.id === PRAYED.id)).toEqual(PRAYED);
  });

  it("offline: from the page this phone kept in the new language, with nothing asked of the website", async () => {
    mockNet.online = false;
    await act(async () => useConnection.setState({ offline: true }));
    mockKept.add("de|/items/prayer/hail-mary");
    await drawCards();
    await speak("de");
    expect(titleOn().props.accessibilityLabel).toBe("Gegrüßet seist du, Maria");
    expect(screen.getByTestId("praying-rem-hail-open").props.accessibilityLabel).toBe(
      "Gegrüßet seist du, Maria",
    );
    expect(mockClient.get).not.toHaveBeenCalled();
    // A language with no kept page offline: the words it was saved with, until the phone is back
    // online, then the page's.
    await speak("vi");
    expect(titleOn().props.accessibilityLabel).toBe("Hail Mary");
    mockNet.online = true;
    await act(async () => useConnection.setState({ offline: false }));
    await act(async () => jest.advanceTimersByTimeAsync(10));
    expect(titleOn().props.accessibilityLabel).toBe("Kinh Kính Mừng");
  });
});

describe("whole targets (tablet F7, F9)", () => {
  beforeEach(async () => {
    await act(async () =>
      useReminders.setState({
        items: [
          ...hourReminders(),
          {
            id: "rem-1",
            kind: "rosary",
            enabled: true,
            hour: 7,
            minute: 0,
            repeat: { kind: "daily" },
          },
        ],
      }),
    );
  });
  afterEach(async () => {
    await act(async () => useReminders.setState({ items: hourReminders() }));
  });

  it.each([
    ["android", 48],
    ["ios", 44],
  ] as const)(
    "on %s, Complete is a whole control high and stands clear of the screen's edge",
    async (os, target) => {
      setOs(os);
      await drawn(<SessionCompleteButton reminderId="rem-1" />);
      const style = flat(screen.getByTestId("session-complete").props.style) as {
        minHeight?: number;
        paddingRight?: number;
      };
      expect(style.minHeight).toBeGreaterThanOrEqual(target);
      // The bar keeps 4 of its own: the box stands 16 from the edge, as the page's words do.
      expect((style.paddingRight ?? 0) + 4).toBe(16);
    },
  );

  it.each([
    ["android", 48],
    ["ios", 44],
  ] as const)(
    "on %s, the reminder's switch is drawn as before inside a whole target, which turns it",
    async (os, target) => {
      setOs(os);
      const off = { enabled: false, days: [], unavailable: false };
      // The card follows the stored reminder, as on the page.
      function Live() {
        const items = useReminders((s) => s.items);
        const item = prayingList(items, off, todayHere()).find((p) => p.id === "rem-1");
        return item ? <PrayingCard item={item} title="The Rosary" today={todayHere()} /> : null;
      }
      await drawn(<Live />);
      const target_ = screen.getByTestId("praying-rem-1-reminder-target");
      const style = flat(target_.props.style) as { minWidth?: number; minHeight?: number };
      expect(style.minWidth).toBeGreaterThanOrEqual(target);
      expect(style.minHeight).toBeGreaterThanOrEqual(target);
      expect(within(target_).getByTestId("praying-rem-1-reminder")).toBeTruthy();
      // Never a stop of its own for the screen reader (the card's actions turn the reminder).
      expect(target_.props.accessible).toBe(false);
      const notify = () => useReminders.getState().items.find((r) => r.id === "rem-1")?.notify;
      // Each press turns it, off and back on (round 5 repair: one way only would pass a single press).
      await act(async () => fireEvent.press(target_));
      expect(notify()).toBe(false);
      // Turning it on asks for the permission first (granted here), then turns it.
      await act(async () => fireEvent.press(screen.getByTestId("praying-rem-1-reminder-target")));
      await act(() => new Promise<void>((done) => setTimeout(done, 10)));
      expect(notify()).not.toBe(false);
    },
  );
});

describe("a moment of prayer's bell row opens its own card (Pixel r2 F-bellrow)", () => {
  const moment: InboxEntry = {
    id: "r:rem-moment@2026-12-12",
    reminderId: "rem-moment",
    kind: "general",
    title: "A moment of prayer",
    url: "/my-content",
    firedAt: "2026-12-12T08:55:00.000Z",
  };

  it("its page is Saved › Prayers & Devotions, put on its card, each opening its own", () => {
    expect(inboxHref(moment)).toBe("/(tabs)/(content)/saved/prayers-devotions?card=rem-moment");
    expect(inboxHref({ ...moment, url: "" })).toBe(cardHref("rem-moment"));
    // Never an id that is not a reminder's.
    expect(cardHref("../x")).toBe("/(tabs)/(content)/saved/prayers-devotions");
    const nav = { push: jest.fn() };
    jest.spyOn(Date, "now").mockReturnValue(1234);
    expect(openInboxEntry(nav, moment)).toBe(true);
    expect(nav.push).toHaveBeenCalledWith(
      "/(tabs)/(content)/saved/prayers-devotions?card=rem-moment&opened=1234",
      { withAnchor: true },
    );
    // A prayer's row is as before: its session page.
    nav.push.mockClear();
    openInboxEntry(nav, {
      ...moment,
      kind: "prayer",
      url: "/prayers/hail-mary",
      title: "Hail Mary",
    });
    expect(nav.push).toHaveBeenCalledWith(
      "/(tabs)/(content)/prayers/hail-mary?title=Hail%20Mary&session=rem-moment",
      { withAnchor: true },
    );
  });
});
