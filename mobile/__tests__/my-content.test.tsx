/**
 * The Saved tab (1.3, T1 and K1; 1.2's My Content, stream D's C1 and C2): its first page (five
 * cards and All saved content), Prayers & Devotions' accessibility tree (each card one stop: its
 * name, then today's state and schedule, with Complete, the reminder, Edit and Remove as its
 * actions; the drawn duplicates left out while a screen reader runs; one card per item), Saints,
 * Sacraments with their paintings, Saved Readings, what each action does and says, and the
 * Complete button of a prayer opened from a reminder.
 */
import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import fs from "node:fs";
import path from "node:path";
import { AccessibilityInfo, Alert, StyleSheet, Text, type AlertButton } from "react-native";

import { ApiError } from "@/api/errors";
import { translate } from "@/i18n";
import { APP_DICTIONARIES } from "@/i18n/app";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { isDone, useCompletions } from "@/inbox/completions";
import { SessionCompleteButton } from "@/inbox/SessionComplete";
import { useInbox } from "@/inbox/store";
import type { JournalEntry } from "@/journal/model";
import { AFTER_REMOVAL_MS, neighbour } from "@/mycontent/removal";
import { SACRAMENT_ART } from "@/mycontent/sacramentArt";
import { useDownloads, type Download } from "@/offline/downloads";
import { signedInForTests } from "@/onboarding/gate";
import { weekFrom, type Reminder, type Weekday } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { useAccount } from "@/store/account";
import { useFavorites, type Favorite } from "@/store/favorites";
import { forgetJournals, useJournals } from "@/store/journals";
import { hourReminders, useReminders } from "@/store/reminders";
import { forgetSavedReadings, useSavedReadings, type SavedReading } from "@/store/savedReadings";
import { useSettings } from "@/store/settings";

jest.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));
/** The bearer calls (the journals' list, src/api/journal.ts): see `journalsServed`. */
type Send = (method: string, path: string, body?: unknown) => Promise<unknown>;
const mockSend: jest.MockedFunction<Send> = jest.fn();
/** No page is served: My Content needs none (the Hours probe answers 404: not served). */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  const get = async () => {
    throw new ApiError("not_found", 404);
  };
  return {
    getApiClient: () => ({
      cached: async () => null,
      get,
      store: async () => undefined,
      keep: async () => undefined,
      send: (...a: [string, string, unknown]) => mockSend(...a),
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
const journal = (id: string, title: string, date: string): JournalEntry => ({
  id,
  title,
  body: "",
  date,
  createdAt: `${date}T08:00:00.000Z`,
  updatedAt: `${date}T08:00:00.000Z`,
  isFavorite: false,
});
const ADVENT_JOURNAL = journal("j1", "Advent", "2026-12-06");
const RETREAT_JOURNAL = journal("j2", "Retreat", "2026-11-20");
/** The journals the server's list answers with (Saved › Journals asks each time it opens). */
let journalsServed: JournalEntry[] = [];

let say: jest.SpyInstance;
beforeEach(async () => {
  journalsServed = [];
  mockSend.mockReset();
  mockSend.mockImplementation(async (method, p) => {
    if (method === "GET" && p.startsWith("/me/journal?")) {
      return { items: journalsServed, page: { hasMore: false } };
    }
    throw new ApiError("not_found", 404);
  });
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
  // React Native's own mock (spyOn returns it, so restoring leaves a test's answer): no screen reader.
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  await act(async () => {
    useReminders.setState({
      items: hourReminders(),
      readings: { enabled: false, days: [], church: null, unavailable: false },
    });
    useFavorites.setState({ items: [] });
    useDownloads.setState({ items: [], busy: [] });
    useCompletions.setState({ items: [] });
    forgetSavedReadings();
    forgetJournals();
  });
});

/** What has been said, with what waits a tick for a move that may come with it (voice.ts). */
const said = () => {
  jest.advanceTimersByTime(1);
  return say.mock.calls.map((c) => c[0] as string);
};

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
/** A card has gone: the cursor has moved on, and what happened has been said. */
const afterRemoval = () => act(async () => jest.advanceTimersByTime(AFTER_REMOVAL_MS + 300));
/** The cards' one stops, in order, by their test IDs (`<prefix>-…-open`). */
const cards = (prefix: string) =>
  screen.getAllByTestId(new RegExp(`^${prefix}-.+-open$`)).map((n) => n.props.testID as string);

/** Opens the Saved tab as its tab bar does (from the Explore main page). */
async function openSaved() {
  const r = await renderRouter(APP, { initialUrl: "/" });
  await act(async () => router.navigate("/my-content"));
  return r;
}

/** Opens Saved › Prayers & Devotions as its card does. */
async function openPrayers() {
  const r = await openSaved();
  await act(async () => router.push("/saved/prayers-devotions"));
  await settle();
  return r;
}

describe("Saved (the tab's first page)", () => {
  it("its title as the other tabs draw theirs, then five cards in the owner's order, each a link with a quiet count", async () => {
    await act(async () =>
      useSavedReadings.setState({
        owner: "test-member",
        items: [
          {
            date: "2026-12-06",
            church: "roman",
            mass: null,
            variant: null,
            title: "Second Sunday of Advent",
            savedAt: "2026-12-06T10:00:00Z",
          },
        ],
        pending: [],
      }),
    );
    // Two journals, their list already brought from the server (Saved › Journals did it).
    await act(async () =>
      useJournals.setState({
        owner: "test-member",
        entries: [ADVENT_JOURNAL, RETREAT_JOURNAL],
        fetched: true,
      }),
    );
    await openSaved();
    expect(await screen.findByTestId("screen-my-content")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Saved" })).toBeTruthy();
    // The 1.2 parts have left the first page.
    for (const part of ["Praying", "Downloaded"]) {
      expect(screen.queryByRole("header", { name: part })).toBeNull();
    }
    expect(screen.queryByRole("link", { name: "Hail Mary" })).toBeNull();
    const cards = within(screen.getByTestId("saved-cards")).getAllByRole("link");
    expect(cards.map((c) => c.props.accessibilityLabel)).toEqual([
      "Prayers & Devotions",
      "Saved Readings",
      "Saints",
      "Sacraments",
      "Journals",
    ]);
    // Hail Mary and the Rosary (prayed) and the Memorare (saved); one reading; Saint Agnes; two
    // journals.
    expect(cards.map((c) => c.props.accessibilityValue?.text)).toEqual(["3", "1", "1", "0", "2"]);
    expect(cards.map((c) => c.props.accessibilityHint)).toEqual([
      "Your prayers and devotions, with their reminders.",
      "The days' readings you saved.",
      "Saints, Our Lady, popes and Doctors of the Church you saved.",
      "The sacraments you saved, each with its painting.",
      "Your journals.",
    ]);
    expect(screen.getByTestId("saved-saints-count")).toHaveTextContent("1");
    expect(screen.getByTestId("saved-journals-count")).toHaveTextContent("2");
    // Every saved thing of every kind, one quiet row under the cards.
    const all = screen.getByRole("button", { name: "All saved content (2)" });
    expect(all.props.accessibilityHint).toBe("Everything you saved, with filters by kind.");
  });

  it("each card opens its own page in the tab; All saved content opens its page, named by the row", async () => {
    const r = await openSaved();
    for (const [name, pathname, heading] of [
      ["Prayers & Devotions", "/saved/prayers-devotions", "Prayers & Devotions"],
      ["Saved Readings", "/saved/readings", "Saved Readings"],
      ["Saints", "/saved/saints", "Saints"],
      ["Sacraments", "/saved/sacraments", "Sacraments"],
      ["Journals", "/saved/journals", "Journals"],
    ] as const) {
      await act(async () => router.navigate("/my-content"));
      await fireEvent.press(await screen.findByRole("link", { name }));
      await waitFor(() => expect(r.getPathname()).toBe(pathname));
      expect(await screen.findByRole("header", { name: heading })).toBeTruthy();
      // Inside the Saved tab, under its tab bar.
      expect(screen.getByTestId("tab-my-content")).toBeSelected();
    }
    await act(async () => router.navigate("/my-content"));
    await fireEvent.press(await screen.findByRole("button", { name: "All saved content (2)" }));
    await waitFor(() => expect(r.getPathname()).toBe("/favorites"));
    // 1.5: the page has the row's words (the number is the row's alone); "Favorites" is retired.
    expect(await screen.findByRole("header", { name: "All saved content" })).toBeTruthy();
  });

  it("Journals opens the journals list, and counts the journals kept here once their list has come", async () => {
    const r = await openSaved();
    // Never brought to this phone: no number is said (it would be a guess).
    const unknown = await screen.findByRole("link", { name: "Journals" });
    expect(unknown.props.accessibilityValue?.text).toBeUndefined();
    expect(screen.queryByTestId("saved-journals-count")).toBeNull();
    journalsServed = [RETREAT_JOURNAL, ADVENT_JOURNAL];
    await fireEvent.press(unknown);
    await waitFor(() => expect(r.getPathname()).toBe("/saved/journals"));
    expect(await screen.findByRole("header", { name: "Journals" })).toBeTruthy();
    // The member's journals, newest date first, inside the Saved tab.
    expect(await screen.findByTestId("journal-j1")).toBeTruthy();
    expect(screen.getAllByTestId(/^journal-j\d$/).map((n) => n.props.testID)).toEqual([
      "journal-j1",
      "journal-j2",
    ]);
    expect(screen.getByTestId("tab-my-content")).toBeSelected();
    await act(async () => router.back());
    await waitFor(() => expect(r.getPathname()).toBe("/my-content"));
    const journals = () => screen.getByRole("link", { name: "Journals" });
    expect(journals().props.accessibilityValue?.text).toBe("2");
    expect(screen.getByTestId("saved-journals-count")).toHaveTextContent("2");
    // One deleted: the count follows the list kept here.
    await act(async () => useJournals.getState().remove("j1"));
    expect(journals().props.accessibilityValue?.text).toBe("1");
    // A server with no journals yet: no number.
    await act(async () => useJournals.getState().setUnavailable(true));
    expect(journals().props.accessibilityValue?.text).toBeUndefined();
    expect(screen.queryByTestId("saved-journals-count")).toBeNull();
  });

  it("the word Saved in every language, and nothing says My Content or Praying any more", () => {
    const words: Record<string, string> = {
      en: "Saved",
      es: "Guardados",
      fr: "Enregistrés",
      it: "Salvati",
      de: "Gespeichert",
      pt: "Salvos",
      pl: "Zapisane",
      la: "Servata",
      tl: "Naka-save",
      vi: "Đã lưu",
      ko: "저장됨",
      zh: "已保存",
    };
    for (const locale of SUPPORTED_LOCALES) {
      expect(translate(locale, "tabs.saved")).toBe(words[locale]);
      for (const key of [
        "saved.prayDailyHint",
        "saved.prayDailyOnHint",
        "saved.prayDailyAdded",
        "saved.prayNovenaHint",
        "saved.prayNovenaAdded",
        "saved.removeTitle",
        "saved.said.removed",
        "saved.remindMeDetail",
      ] as const) {
        const text = translate(locale, key);
        expect(text).not.toBe(key);
        // 1.2's names: My Content and its Praying part, in each language.
        expect(text).not.toMatch(
          /My Content|Praying|Mi contenido|Mon contenu|Miei contenuti|Meine Inhalte|Meu conteúdo|Moich treściach|Rebus meis|Nilalaman Ko|Nội dung tôi|내 콘텐츠|我的内容/,
        );
      }
    }
  });

  it("no word the app still uses names the tab My Content, in any of the 12 languages", () => {
    // The 1.2 tab's name in each language, with the other cases the words used (pl, la, de).
    const OLD_NAME: Record<string, RegExp> = {
      en: /My Content/i,
      es: /Mi contenido/i,
      fr: /Mon contenu/i,
      it: /Miei contenuti/i,
      de: /Meinen? Inhalten?/i,
      pt: /Meu conteúdo/i,
      pl: /Moje treści|Moich treści/i,
      la: /Res meae|Rebus meis|Res meas/i,
      tl: /Nilalaman Ko/i,
      vi: /Nội dung (của )?tôi/i,
      ko: /내 콘텐츠/,
      zh: /我的内容/,
    };
    const naming = new Set(
      SUPPORTED_LOCALES.flatMap((locale) =>
        Object.entries(APP_DICTIONARIES[locale])
          .filter(([, text]) => OLD_NAME[locale].test(text))
          .map(([key]) => key),
      ),
    );
    // Those words may stay in the dictionaries (retired), but nothing draws or says them.
    const ROOT = path.join(__dirname, "..");
    const sources = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) return full === path.join(ROOT, "src", "i18n") ? [] : sources(full);
        return /\.(ts|tsx)$/.test(e.name) ? [full] : [];
      });
    const code = [...sources(path.join(ROOT, "src")), ...sources(path.join(ROOT, "app"))]
      .map((f) => fs.readFileSync(f, "utf8"))
      .join("\n");
    expect(
      [...naming].filter((key) => code.includes(`"${key}"`) || code.includes(`'${key}'`)),
    ).toEqual([]);
  });
});

describe("Saved › Prayers & Devotions", () => {
  it("each card is one stop with its actions; prayed first in the order of the day, then what is saved", async () => {
    await openPrayers();
    expect(await screen.findByTestId("screen-saved-prayers")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Prayers & Devotions" })).toBeTruthy();
    // The order of the day: Hail Mary (7:00) before the Rosary (20:00).
    const hail = await screen.findByRole("link", { name: "Hail Mary" });
    expect(hail.props.accessibilityValue.text).toMatch(
      /^Due today at 7:00\sAM\. Daily at 7:00\sAM$/,
    );
    expect(hail.props.accessibilityHint).toBe("Opens it to pray.");
    expect(hail.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
      "Mark as prayed",
      "Turn reminder off",
      "Edit reminder",
      "Remove from Prayers & Devotions",
    ]);
    const rosary = screen.getByRole("link", { name: "The Rosary" });
    expect(rosary.props.accessibilityValue.text).toMatch(/^Next: .+\. .+\. Reminder off$/);
    expect(rosary.props.accessibilityActions[1].label).toBe("Turn reminder on");
    expect(screen.getByRole("switch", { name: "Reminder for Hail Mary" }).props.value).toBe(true);
    expect(screen.getByRole("switch", { name: "Reminder for The Rosary" }).props.value).toBe(false);
    // Then the saved prayers (the Memorare); never a saint.
    const memorare = screen.getByRole("link", { name: "Memorare" });
    expect(memorare.props.accessibilityValue.text).toBe("Prayer");
    expect(screen.queryByRole("link", { name: "Saint Agnes" })).toBeNull();
    const order = screen
      .getAllByTestId(/^(praying|favorite)-.+-open$/)
      .map((n) => n.props.testID as string);
    expect(order).toEqual([
      "praying-rem-1-open",
      "praying-rem-2-open",
      "favorite-prayer-memorare-open",
    ]);
    expect(screen.getByRole("button", { name: "Add a prayer" }).props.accessibilityHint).toBe(
      "Choose a prayer, an Hour, the Rosary or the Chaplet, and when to pray it.",
    );
  });

  it("one card per item: a saved prayer that is prayed is its prayer's card (the Rosary is its guide); Remove takes both out", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await act(async () =>
      useFavorites.setState({
        items: [
          {
            id: "g1",
            type: "guide",
            slug: "how-to-pray-the-rosary",
            title: "How to Pray the Rosary",
            savedAt: "2026-12-04",
          },
          {
            id: "g2",
            type: "guide",
            slug: "examination-of-conscience",
            title: "Examination of Conscience",
            savedAt: "2026-12-03",
          },
          {
            id: "sp1",
            type: "spiritual-practice",
            slug: "lectio-divina",
            title: "Lectio Divina",
            savedAt: "2026-12-02",
          },
          {
            id: "p2",
            type: "prayer",
            slug: "hail-mary",
            title: "Hail Mary",
            savedAt: "2026-12-01",
          },
          {
            id: "s1",
            type: "saint",
            slug: "saint-agnes",
            title: "Saint Agnes",
            savedAt: "2026-11-30",
          },
        ],
      }),
    );
    await openPrayers();
    await screen.findByRole("link", { name: "Hail Mary" });
    expect(screen.getAllByRole("link", { name: "Hail Mary" })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "How to Pray the Rosary" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "The Rosary" })).toHaveLength(1);
    // A guide and a practice saved are here too, newest first, after what is prayed.
    expect(
      screen.getAllByTestId(/^(praying|favorite)-.+-open$/).map((n) => n.props.testID as string),
    ).toEqual([
      "praying-rem-1-open",
      "praying-rem-2-open",
      "favorite-guide-examination-of-conscience-open",
      "favorite-spiritual-practice-lectio-divina-open",
    ]);
    // Removing the prayed card takes its saved page out of Saved too.
    await act(async () =>
      fireEvent(screen.getByRole("link", { name: "Hail Mary" }), "accessibilityAction", {
        nativeEvent: { actionName: "remove" },
      }),
    );
    const [title, body, buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
    expect(title).toBe("Remove from Prayers & Devotions?");
    expect(body).toBe(
      "“Hail Mary” will be removed from Saved, with its reminder. Your downloads stay.",
    );
    await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
    expect(useReminders.getState().items.some((r) => r.id === "rem-1")).toBe(false);
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual([
      "how-to-pray-the-rosary",
      "examination-of-conscience",
      "lectio-divina",
      "saint-agnes",
    ]);
    await afterRemoval();
    expect(said()).toContain("Hail Mary was removed from Prayers & Devotions.");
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
    const r = await openPrayers();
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
    await openPrayers();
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
    const days = weekFrom(todayHere()).map((date) => ({ date, celebration: null }));
    await act(async () =>
      useReminders.setState({
        items: hourReminders(),
        readings: { enabled: true, days, church: null, unavailable: false },
      }),
    );
    await openPrayers();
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
    await openPrayers();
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

  it("the reminder switch: off keeps the prayer in Prayers & Devotions; on asks for notifications first", async () => {
    await openPrayers();
    const sw = await screen.findByRole("switch", { name: "Reminder for Hail Mary" });
    await act(async () => fireEvent(sw, "valueChange", false));
    expect(useReminders.getState().items.find((r) => r.id === "rem-1")).toMatchObject({
      enabled: true,
      notify: false,
    });
    expect(said()).toContain("Reminder off for Hail Mary. It stays in Prayers & Devotions.");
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

  it("Remove asks first, then takes the prayer and its marks out of Prayers & Devotions", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await act(async () => useCompletions.getState().complete("rem-1", todayHere()));
    await openPrayers();
    await act(async () =>
      fireEvent.press(
        await screen.findByRole("button", { name: "Remove Hail Mary from Prayers & Devotions" }),
      ),
    );
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, body, buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
    expect(title).toBe("Remove from Prayers & Devotions?");
    expect(body).toBe(
      "“Hail Mary” will be removed from Saved, with its reminder. Your downloads stay.",
    );
    expect(useReminders.getState().items.some((r) => r.id === "rem-1")).toBe(true);
    await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
    expect(useReminders.getState().items.some((r) => r.id === "rem-1")).toBe(false);
    expect(useCompletions.getState().items).toEqual([]);
    await afterRemoval();
    expect(said()).toContain("Hail Mary was removed from Prayers & Devotions.");
    expect(screen.queryByRole("link", { name: "Hail Mary" })).toBeNull();
  });

  describe("after a Remove the screen reader is never left on a card that is gone", () => {
    it("the next card of its part, or the one before it; then what happened is said", async () => {
      expect(neighbour(["a", "b", "c"], "b")).toBe("c");
      expect(neighbour(["a", "b", "c"], "c")).toBe("b");
      expect(neighbour(["a"], "a")).toBeNull();
      expect(neighbour(["a"], "x")).toBeNull();
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      await openPrayers();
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
      await afterRemoval();
      expect(log).toEqual([
        `focus:${expected}`,
        "said:Hail Mary was removed from Prayers & Devotions.",
      ]);
    });

    it("a saint: the next saint; the page's last card: its words in the middle of the page", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      await act(async () =>
        useFavorites.setState({
          items: [
            {
              id: "s1",
              type: "saint",
              slug: "saint-agnes",
              title: "Saint Agnes",
              savedAt: "2026-12-02",
            },
            {
              id: "s2",
              type: "pope",
              slug: "saint-pius-x",
              title: "Saint Pius X",
              savedAt: "2026-12-01",
            },
          ],
        }),
      );
      await openSaved();
      await act(async () => router.push("/saved/saints"));
      await screen.findByRole("link", { name: "Saint Agnes" });
      expect(cards("favorite")).toEqual([
        "favorite-saint-saint-agnes-open",
        "favorite-pope-saint-pius-x-open",
      ]);
      await settle();
      const log = track();
      await act(async () =>
        fireEvent.press(
          screen.getByRole("button", { name: "Remove Saint Agnes from saved content" }),
        ),
      );
      let [, , buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
      await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
      await afterRemoval();
      expect(log).toEqual([
        "focus:favorite-pope-saint-pius-x-open",
        "said:Saint Agnes was removed from your saved content.",
      ]);
      // The last saint goes: the cursor goes to the page's words, "No Saints".
      log.length = 0;
      await act(async () =>
        fireEvent.press(
          screen.getByRole("button", { name: "Remove Saint Pius X from saved content" }),
        ),
      );
      [, , buttons] = alert.mock.calls[1]! as [string, string, AlertButton[]];
      await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
      await afterRemoval();
      expect(log).toEqual([
        "focus:saints-empty-words",
        "said:Saint Pius X was removed from your saved content.",
      ]);
      expect(screen.getByLabelText("No Saints")).toBeTruthy();
    });
  });

  it("twelve hundred saints: all are on the page, and only those near the window are drawn", async () => {
    const items = Array.from({ length: 1200 }, (_, i) => ({
      id: `s${i}`,
      type: "saint" as const,
      slug: `saint-${i}`,
      title: `Saint ${i}`,
      savedAt: "2026-12-02",
    }));
    await act(async () => useFavorites.setState({ items }));
    await openSaved();
    expect(screen.getByTestId("saved-saints-count")).toHaveTextContent("1200");
    await act(async () => router.push("/saved/saints"));
    const first = await screen.findByRole("link", { name: "Saint 0" });
    const drawn = cards("favorite").length;
    expect(drawn).toBeGreaterThanOrEqual(30);
    expect(drawn).toBeLessThan(200);
    let list = first.parent;
    while (list && !Array.isArray(list.props.data)) list = list.parent;
    expect(list!.props.data).toHaveLength(1200);
  });

  it("while a screen reader runs, the drawn boxes and switches are left out (the card's actions do them)", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    await openPrayers();
    expect(await screen.findByRole("link", { name: "Hail Mary" })).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole("switch", { name: "Reminder for Hail Mary" })).toBeNull(),
    );
    expect(screen.queryByRole("button", { name: "Mark Hail Mary as prayed today" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove Memorare from saved content" })).toBeNull();
    // What stays: the cards (their actions do it) and Add a prayer.
    expect(screen.getByRole("link", { name: "Memorare" }).props.accessibilityActions).toHaveLength(
      1,
    );
    expect(screen.getByRole("button", { name: "Add a prayer" })).toBeTruthy();
  });

  it("empty, each page says so in the middle, faded; Add a prayer opens the editor", async () => {
    await act(async () => {
      useReminders.setState({ items: hourReminders() });
      useFavorites.setState({ items: [] });
      useDownloads.setState({ items: [], busy: [] });
    });
    await openSaved();
    for (const [pathname, id, words] of [
      ["/saved/readings", "readings-empty", "No Readings"],
      ["/saved/saints", "saints-empty", "No Saints"],
      ["/saved/sacraments", "sacraments-empty", "No Sacraments"],
      ["/saved/prayers-devotions", "prayers-empty", "No Prayers or Devotions"],
    ] as const) {
      await act(async () => router.navigate("/my-content"));
      await act(async () => router.push(pathname));
      const empty = await screen.findByTestId(id);
      // Centred in the page (a tall area, its words in the middle), one stop for the words.
      expect(StyleSheet.flatten(empty.props.style)).toMatchObject({
        justifyContent: "center",
        alignItems: "center",
      });
      expect(StyleSheet.flatten(empty.props.style).minHeight).toBeGreaterThan(200);
      expect(within(empty).getByLabelText(words)).toBeTruthy();
      expect(within(empty).getByText(words)).toBeTruthy();
    }
    // Prayers & Devotions: no lede over nothing, and Add a prayer under the words.
    expect(screen.queryByText(/^Open a prayer to pray it/)).toBeNull();
    const empty = screen.getByTestId("prayers-empty");
    await act(async () =>
      fireEvent.press(within(empty).getByRole("button", { name: "Add a prayer" })),
    );
    expect(await screen.findByTestId("screen-reminder-edit")).toBeTruthy();
    expect(screen.getByRole("button", { name: "The Rosary" })).toBeTruthy();
    expect(
      screen.getByRole("switch", {
        name: "Remind me, A notification at this time. Off, the prayer stays in Prayers & Devotions.",
      }).props.accessibilityState,
    ).toMatchObject({ checked: true });
  });
});

describe("Saved › Sacraments (K1)", () => {
  const SACRAMENTS: Favorite[] = [
    { id: "m", type: "sacrament", slug: "matrimony", title: "Matrimony", savedAt: "2026-12-05" },
    {
      id: "x",
      type: "sacrament",
      slug: "the-seven-sacraments",
      title: "The Seven Sacraments",
      savedAt: "2026-12-04",
    },
    {
      id: "e",
      type: "sacrament",
      slug: "the-holy-eucharist",
      title: "The Holy Eucharist",
      savedAt: "2026-12-03",
    },
    { id: "b", type: "sacrament", slug: "baptism", title: "Baptism", savedAt: "2026-12-02" },
  ];
  const ART = ": a detail of The Seven Sacraments by Rogier van der Weyden";

  async function openSacraments() {
    await act(async () => useFavorites.setState({ items: SACRAMENTS }));
    const r = await openSaved();
    await act(async () => router.push("/saved/sacraments"));
    expect(await screen.findByTestId("screen-saved-sacraments")).toBeTruthy();
    return r;
  }

  it("each sacrament saved is a large card with its painting, in the Catechism's order, one stop named by its painting", async () => {
    const r = await openSacraments();
    expect(screen.getByRole("header", { name: "Sacraments" })).toBeTruthy();
    expect(cards("(sacrament-art|favorite)")).toEqual([
      "sacrament-art-baptism-open",
      "sacrament-art-the-holy-eucharist-open",
      "sacrament-art-matrimony-open",
      // A page about the sacraments that is none of the seven: a plain card, after them.
      "favorite-sacrament-the-seven-sacraments-open",
    ]);
    const baptism = screen.getByRole("link", { name: `Baptism${ART}` });
    expect(baptism.props.accessibilityHint).toBe("Opens its page.");
    expect(baptism.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
      "Remove",
    ]);
    // The website's name for it ("Holy Communion"), not the published row's.
    expect(screen.getByRole("link", { name: `Holy Communion${ART}` })).toBeTruthy();
    expect(screen.getByRole("link", { name: `Matrimony${ART}` })).toBeTruthy();
    expect(screen.getByTestId("sacrament-art-matrimony")).toHaveTextContent(/Matrimony/);
    // Its painting: the card's full width, 4:5, inside the card's one stop. The frame holds the
    // shape and the picture fills it.
    const painting = screen.getByTestId("sacrament-art-baptism-painting");
    expect(painting.props.source).toEqual(SACRAMENT_ART.BAPTISM);
    expect(painting.props.accessible).toBe(false);
    expect(
      StyleSheet.flatten(screen.getByTestId("sacrament-art-baptism-frame").props.style),
    ).toMatchObject({ width: "100%", aspectRatio: 4 / 5 });
    // React Native draws an Image with its file's own size (1200 × 1500) under the style given;
    // with that, the picture must still fill the frame (on the simulator a fixed 1500-point
    // height won over the aspect ratio).
    expect(StyleSheet.flatten([{ width: 1200, height: 1500 }, painting.props.style])).toMatchObject(
      { width: "100%", height: "100%" },
    );
    expect(screen.getByTestId("sacrament-art-the-holy-eucharist-painting").props.source).toEqual(
      SACRAMENT_ART.EUCHARIST,
    );
    expect(screen.getByRole("link", { name: "The Seven Sacraments" })).toBeTruthy();
    expect(screen.queryByTestId("sacrament-art-the-seven-sacraments")).toBeNull();
    await fireEvent.press(baptism);
    await waitFor(() => expect(r.getPathname()).toBe("/sacraments/baptism"));
  });

  it("Remove asks as the website asks; the cursor goes to the next painting, then it is said", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await openSacraments();
    const eucharist = screen.getByRole("link", { name: `Holy Communion${ART}` });
    await settle();
    const log = track();
    await act(async () =>
      fireEvent(eucharist, "accessibilityAction", { nativeEvent: { actionName: "remove" } }),
    );
    const [title, body, buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
    expect(title).toBe("Remove saved item");
    expect(body).toBe(translate("en", "site:profile.saved.removeBody", { name: "Holy Communion" }));
    expect(buttons.map((b) => b.text)).toEqual(["Cancel", "Remove"]);
    await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual([
      "matrimony",
      "the-seven-sacraments",
      "baptism",
    ]);
    await afterRemoval();
    expect(log).toEqual([
      "focus:sacrament-art-matrimony-open",
      "said:Holy Communion was removed from your saved content.",
    ]);
    // The red link at the foot (left out while a screen reader runs) asks the same.
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Remove Baptism from saved content" })),
    );
    expect(alert.mock.calls[1]![0]).toBe("Remove saved item");
  });
});

describe("Saved › Saved Readings", () => {
  const ADVENT: SavedReading = {
    date: "2026-12-06",
    church: "roman",
    mass: null,
    variant: null,
    title: "Second Sunday of Advent",
    savedAt: "2026-12-06T10:00:00Z",
  };
  const FOREFATHERS: SavedReading = {
    date: "2026-12-13",
    church: "byzantine",
    mass: null,
    variant: null,
    title: "Sunday of the Holy Forefathers",
    savedAt: "2026-12-05T10:00:00Z",
  };
  const VIGIL: SavedReading = {
    date: "2026-12-24",
    church: "roman",
    mass: "vigil",
    variant: null,
    title: "",
    savedAt: "2026-12-04T10:00:00Z",
  };

  async function openReadings(items: SavedReading[]) {
    await act(async () => useSavedReadings.setState({ owner: "test-member", items, pending: [] }));
    const r = await openSaved();
    await act(async () => router.push("/saved/readings"));
    expect(await screen.findByTestId("screen-saved-readings")).toBeTruthy();
    return r;
  }

  it("each day saved is one stop: its name, the date, and the Church when not the calendar's", async () => {
    const r = await openReadings([ADVENT, FOREFATHERS, VIGIL]);
    expect(screen.getByRole("header", { name: "Saved Readings" })).toBeTruthy();
    expect(cards("saved-reading")).toEqual([
      "saved-reading-2026-12-06-roman-open",
      "saved-reading-2026-12-13-byzantine-open",
      "saved-reading-2026-12-24-roman-vigil-open",
    ]);
    const advent = screen.getByRole("link", { name: "Second Sunday of Advent" });
    expect(advent.props.accessibilityValue.text).toBe("Sunday, December 6, 2026");
    expect(advent.props.accessibilityHint).toBe("Opens that day's readings in the Calendar.");
    expect(advent.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
      "Remove from Saved Readings",
    ]);
    expect(
      screen.getByRole("link", { name: "Sunday of the Holy Forefathers" }).props.accessibilityValue
        .text,
    ).toBe("Sunday, December 13, 2026. Byzantine");
    // Saved without a name: the date is its name, said once.
    const vigil = screen.getByRole("link", { name: "Thursday, December 24, 2026" });
    expect(vigil.props.accessibilityValue?.text).toBeUndefined();
    // It opens on the calendar at its day's readings, in the Church and Mass it was saved under.
    await fireEvent.press(screen.getByRole("link", { name: "Sunday of the Holy Forefathers" }));
    await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
    expect(r.getSearchParams()).toMatchObject({
      date: "2026-12-13",
      part: "readings",
      church: "byzantine",
    });
    await act(async () => router.navigate("/saved/readings"));
    await fireEvent.press(await screen.findByRole("link", { name: "Thursday, December 24, 2026" }));
    await waitFor(() => expect(r.getSearchParams()).toMatchObject({ mass: "vigil" }));
  });

  it("Remove asks first; the cursor goes to the next day, then the page's words after the last", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await openReadings([ADVENT, FOREFATHERS]);
    await settle();
    const log = track();
    await act(async () =>
      fireEvent.press(
        screen.getByRole("button", { name: "Remove Second Sunday of Advent from Saved Readings" }),
      ),
    );
    let [title, body, buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
    expect(title).toBe("Remove these readings from Saved Readings?");
    expect(body).toBe("Second Sunday of Advent");
    expect(buttons.map((b) => b.text)).toEqual(["Cancel", "Remove"]);
    await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
    // Gone here; the account hears of it next.
    expect(useSavedReadings.getState().items.map((i) => i.date)).toEqual(["2026-12-13"]);
    expect(useSavedReadings.getState().pending).toEqual([
      expect.objectContaining({ op: "delete", key: "2026-12-06|roman||" }),
    ]);
    await afterRemoval();
    expect(log).toEqual([
      "focus:saved-reading-2026-12-13-byzantine-open",
      "said:Second Sunday of Advent removed from Saved Readings.",
    ]);
    log.length = 0;
    await act(async () =>
      fireEvent(
        screen.getByRole("link", { name: "Sunday of the Holy Forefathers" }),
        "accessibilityAction",
        { nativeEvent: { actionName: "remove" } },
      ),
    );
    [title, body, buttons] = alert.mock.calls[1]! as [string, string, AlertButton[]];
    expect(body).toBe("Sunday of the Holy Forefathers");
    await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
    await afterRemoval();
    expect(log).toEqual([
      "focus:readings-empty-words",
      "said:Sunday of the Holy Forefathers removed from Saved Readings.",
    ]);
    expect(within(screen.getByTestId("readings-empty")).getByLabelText("No Readings")).toBeTruthy();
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
    await openPrayers();
    await act(async () =>
      fireEvent.press(await screen.findByRole("button", { name: "Add a prayer" })),
    );
    await screen.findByTestId("screen-reminder-edit");
    await act(async () => fireEvent.press(screen.getByTestId("kind-prayer")));
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Divine Mercy Novena" })),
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

  it("Save speaks of a reminder only when there is one, for a new prayer and for one kept", async () => {
    jest.spyOn(Notifications, "getPermissionsAsync").mockResolvedValue({
      granted: true,
      status: "granted",
    } as never);
    const add = async (prayer: string, remind: boolean) => {
      await act(async () =>
        fireEvent.press(await screen.findByRole("button", { name: "Add a prayer" })),
      );
      await screen.findByTestId("screen-reminder-edit");
      await act(async () => fireEvent.press(screen.getByTestId("kind-prayer")));
      const page = within(screen.getByTestId("screen-reminder-edit"));
      await act(async () => fireEvent.press(page.getByLabelText(prayer)));
      if (!remind) await act(async () => fireEvent.press(screen.getByTestId("reminder-notify")));
      await act(async () => fireEvent.press(screen.getByTestId("reminder-save")));
      await waitFor(() => expect(screen.queryByTestId("screen-reminder-edit")).toBeNull());
      await settle();
    };
    const change = async (remind: boolean) => {
      const { id, notify } = useReminders
        .getState()
        .items.find((r) => r.prayer?.slug === "memorare")!;
      await act(async () => router.push({ pathname: "/reminders/edit", params: { id } }));
      await screen.findByTestId("screen-reminder-edit");
      if ((notify !== false) !== remind) {
        await act(async () => fireEvent.press(screen.getByTestId("reminder-notify")));
      }
      await act(async () => fireEvent.press(screen.getByTestId("reminder-save")));
      await waitFor(() => expect(screen.queryByTestId("screen-reminder-edit")).toBeNull());
      await settle();
    };
    await act(async () => {
      useReminders.setState({ items: hourReminders() });
      useFavorites.setState({
        items: ["Memorare", "Glory Be"].map((title) => ({
          id: title,
          type: "prayer",
          slug: title.toLowerCase().replace(" ", "-"),
          title,
          savedAt: "2026-12-01",
        })),
      });
    });
    await openPrayers();
    await settle();

    // "Remind me" off: it is in Prayers & Devotions, and no notification will come.
    say.mockClear();
    await add("Memorare", false);
    expect(useReminders.getState().items.find((r) => r.prayer?.slug === "memorare")).toEqual(
      expect.objectContaining({ enabled: true, notify: false }),
    );
    expect(said()).toContain("Memorare was added to Prayers & Devotions.");
    expect(said().join(" ")).not.toMatch(/reminder/i);

    say.mockClear();
    await change(false);
    expect(said()).toContain("Saved");
    expect(said().join(" ")).not.toMatch(/reminder/i);

    // On: the reminder is what was saved.
    say.mockClear();
    await change(true);
    expect(said()).toContain("Reminder saved.");

    say.mockClear();
    await add("Glory Be", true);
    expect(said()).toContain(translate("en", "reminders.savedPrayer"));
    expect(translate("en", "reminders.savedPrayer")).toMatch(/^Reminder saved\./);
  });

  it("choosing a prayer, the editor finds one among the prayers, novenas or devotions (each prays daily)", async () => {
    const r = await openPrayers();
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
