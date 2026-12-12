/**
 * The prayer streak in Profile (1.4, design D6; src/profile/PrayerStreak.tsx and
 * src/streak/useStreak.ts): the one centred line under the member's name, in all 12 languages,
 * kept true at midnight, on return to the app and when the phone's zone changes; and Profile
 * settings' row that erases it. In the app's own pages, as the member meets them.
 */
import * as Haptics from "expo-haptics";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import {
  AccessibilityInfo,
  Alert,
  AppState,
  StyleSheet,
  type AlertButton,
  type AppStateStatus,
} from "react-native";

import type { PrayerDaysChange } from "@/api/account";
import { ApiError } from "@/api/errors";
import { translate } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { addDays } from "@/reminders/model";
import { ErasePrayerStreakRow, PrayerStreak } from "@/profile/PrayerStreak";
import { useAccount } from "@/store/account";
import { forgetPrayerDays, leavePrayerDays, usePrayerDays } from "@/store/prayerDays";
import { useSettings } from "@/store/settings";
import { recordCompleted, takeBackCompleted } from "@/streak/record";
import { setAccountApi, syncPrayerDays } from "@/sync/account";

let mockZone = "America/New_York";
/** How often the phone's zone has been asked for. */
let mockLooks = 0;
jest.mock("@/screens/time", () => ({
  ...jest.requireActual<object>("@/screens/time"),
  deviceTimeZone: () => {
    mockLooks++;
    return mockZone;
  },
}));

const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
  photoUrl: null,
};
/** Saturday 12 December 2026, noon in New York. */
const NOON = Date.parse("2026-12-12T17:00:00.000Z");
const TODAY = "2026-12-12";

/** The account's days of prayer, as the website keeps them, and what it was asked. */
const account = {
  days: [] as string[],
  offline: false,
  /** Its answer waits until this is let go. */
  slow: null as Promise<void> | null,
  asked: [] as (PrayerDaysChange | "GET")[],
};
const reach = async () => {
  if (account.slow) await account.slow;
  if (account.offline) throw new ApiError("offline", 0);
};
const mockApi = {
  agreement: async () => null,
  agreementCheck: async () => ({ doc: null, state: "absent" }),
  me: async () => null,
  prayerDays: async () => {
    account.asked.push("GET");
    await reach();
    return [...account.days];
  },
  changePrayerDays: async (c: PrayerDaysChange) => {
    account.asked.push(c);
    await reach();
    const kept = new Set(c.clear ? [] : account.days);
    for (const d of c.remove ?? []) kept.delete(d);
    for (const d of c.add ?? []) kept.add(d);
    account.days = [...kept].sort().reverse();
    return [...account.days];
  },
};
jest.mock("@/api/index", () => {
  const { ApiError: Refused } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new Refused("offline", 0);
      },
      store: async () => undefined,
    }),
    getAccountApi: () => mockApi,
    getSession: () => ({ signedIn: async () => true }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const APP = path.join(__dirname, "..", "app");
jest.setTimeout(30_000);

const store = () => usePrayerDays.getState();
/** The last `n` days prayed, up to `last` (today). */
const run = (n: number, last = TODAY) => Array.from({ length: n }, (_, i) => addDays(last, -i));
/** This phone has `days`, which the account has answered for. */
const prayed = (days: string[], owner = "u1", lastZone: string | null = mockZone) =>
  act(async () => {
    account.days = [...days];
    usePrayerDays.setState({ owner, days, pending: {}, clear: null, marks: {}, lastZone });
  });

/** Where the screen reader is put (by test id) and what is said, in order. */
let heard: string[] = [];
/** The same without what the other tabs say (offline here, they have nothing to show). */
const heardHere = () => heard.filter((h) => !h.startsWith("said:You're offline"));
let appListeners: ((s: AppStateStatus) => void)[] = [];
/** The app comes to the front or leaves it. */
const app = (state: AppStateStatus) =>
  act(async () => {
    for (const f of [...appListeners]) f(state);
  });
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const SECOND = 1000;
const MINUTE = 60 * SECOND;

beforeAll(async () => {
  await usePrayerDays.persist.rehydrate();
});
beforeEach(async () => {
  jest.useFakeTimers({ now: NOON });
  mockZone = "America/New_York";
  heard = [];
  appListeners = [];
  Object.assign(account, { days: [], offline: false, slow: null, asked: [] });
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type === "focus" && id) heard.push(`focus:${id}`);
  });
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation((text) => void heard.push(`said:${text}`));
  jest.spyOn(AppState, "addEventListener").mockImplementation((event, f) => {
    const listener = f as (s: AppStateStatus) => void;
    if (event === "change") appListeners.push(listener);
    return { remove: () => (appListeners = appListeners.filter((x) => x !== listener)) } as never;
  });
  await act(async () => {
    useSettings.setState({ locale: "en", appearance: "light" });
    signedInForTests(EMMA);
    forgetPrayerDays();
    setAccountApi(mockApi as never);
  });
  jest.mocked(Haptics.notificationAsync).mockClear();
  jest.mocked(Haptics.selectionAsync).mockClear();
  jest.mocked(Haptics.impactAsync).mockClear();
});
afterEach(() => {
  jest.restoreAllMocks();
});

async function openProfile() {
  const r = await renderRouter(APP, { initialUrl: "/profile" });
  await screen.findByTestId("profile-name");
  await pass(520);
  return r;
}
async function openSettings() {
  const r = await openProfile();
  await fireEvent.press(await screen.findByTestId("profile-settings"));
  await screen.findByTestId("screen-profile-settings");
  await pass(520);
  heard = [];
  return r;
}
const line = () => screen.queryByTestId("prayer-streak");
/** The line as it is drawn (its spaces that never break are written "_"). */
const drawn = () => {
  const words = line()?.props.children as string | undefined;
  return words === undefined ? null : words.replaceAll("\u00a0", "_");
};

/** The screen reader's stops under the node with this test id, in their order. */
function stops(testID: string): string[] {
  type Node = { type?: unknown; props: Record<string, unknown>; children?: (Node | string)[] };
  const out: string[] = [];
  const words = (n: Node): string =>
    (n.children ?? []).map((c) => (typeof c === "string" ? c : words(c))).join("");
  const walk = (n: Node) => {
    if (n.props.accessibilityElementsHidden === true) return;
    if (n.props.importantForAccessibility === "no-hide-descendants") return;
    const text = n.type === "Text" && n.props.accessible !== false;
    if (n.props.accessible === true || text) {
      out.push((n.props.accessibilityLabel as string | undefined) ?? words(n));
      return;
    }
    for (const c of n.children ?? []) if (typeof c !== "string") walk(c);
  };
  walk(screen.getByTestId(testID) as unknown as Node);
  return out;
}

describe("the line under the name", () => {
  it("shows from two days in a row, centred, in the page's look, and says it in words", async () => {
    await openProfile();
    expect(line()).toBeNull();
    await prayed(run(1));
    expect(line()).toBeNull();
    await prayed(run(2));
    expect(drawn()).toBe("Prayer streak 🔥_2_days");
    await prayed(run(5));
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    expect(line()!.props.accessibilityLabel).toBe("Prayer streak, 5 days in a row");
    expect(StyleSheet.flatten(line()!.props.style)).toMatchObject({ textAlign: "center" });
    expect(within(screen.getByTestId("profile-hero")).getByTestId("prayer-streak")).toBeTruthy();
    // With large text it wraps; nothing keeps it to one line or stops it from growing.
    expect(line()!.props.numberOfLines).toBeUndefined();
    expect(line()!.props.allowFontScaling).not.toBe(false);
  });

  it("is one stop, right after the name, and nothing to press", async () => {
    await prayed(run(5));
    await openProfile();
    const all = stops("screen-profile");
    const name = all.indexOf("Emma Dawson");
    expect(all.slice(name, name + 3)).toEqual([
      "Emma Dawson",
      "Prayer streak, 5 days in a row",
      "Goals",
    ]);
    expect(all.filter((s) => s.includes("streak"))).toHaveLength(1);
    const { accessibilityRole, onPress, onClick, accessibilityLiveRegion } = line()!.props;
    expect([accessibilityRole, onPress, onClick, accessibilityLiveRegion]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("the page still starts on the name, with a streak or without", async () => {
    await prayed(run(5));
    const r = await openProfile();
    expect(heardHere()).toEqual(["focus:profile-name"]);
    await r.unmount();
    heard = [];
    await prayed([]);
    await openProfile();
    expect(heardHere()).toEqual(["focus:profile-name"]);
  });

  it.each([
    ["en", "Prayer streak 🔥_2_days", "Prayer streak, 2 days in a row"],
    ["es", "Racha de oración 🔥_2_días", "Racha de oración, 2 días seguidos"],
    ["fr", "Série de prières 🔥_2_jours", "Série de prières, 2 jours d’affilée"],
    ["it", "Serie di preghiera 🔥_2_giorni", "Serie di preghiera, 2 giorni di fila"],
    ["de", "Gebetsserie 🔥_2_Tage", "Gebetsserie, 2 Tage in Folge"],
    ["pt", "Sequência de oração 🔥_2_dias", "Sequência de oração, 2 dias seguidos"],
    ["pl", "Seria modlitwy 🔥_2_dni", "Seria modlitwy, 2 dni z rzędu"],
    ["la", "Series orationum 🔥_2_dies", "Series orationum, 2 dies continui"],
    [
      "tl",
      "Sunod-sunod na panalangin 🔥_2_araw",
      "Sunod-sunod na panalangin, 2 magkakasunod na araw",
    ],
    ["vi", "Chuỗi cầu_nguyện 🔥_2_ngày", "Chuỗi cầu nguyện, 2 ngày liên tiếp"],
    ["ko", "연속 기도 🔥_2일", "연속 기도, 2일 연속"],
    ["zh", "连续祈祷 🔥_2_天", "连续祈祷，已连续 2 天"],
  ] as const)("in %s, with the right plural for every number", async (locale, two, said) => {
    await openProfile();
    await act(async () => useSettings.setState({ locale }));
    for (const n of [2, 3, 4, 5, 6, 9, 11, 12, 14, 21, 22, 25, 100, 101, 112, 365]) {
      await prayed(run(n));
      // Filipino alone has another form between these: a linker after 4, 6 and 9 (apat na araw).
      const linked = locale === "tl" && [4, 6, 9].includes(n % 10);
      expect(drawn()).toBe(two.replace("2", linked ? `${n}_na` : String(n)));
      expect(line()!.props.accessibilityLabel).toBe(
        said.replace("2", linked ? `${n} na` : String(n)),
      );
    }
  });

  it("another member's days, or none signed in, show nothing", async () => {
    await prayed(run(9), "someone-else");
    await openProfile();
    expect(line()).toBeNull();
  });

  it("grows when a prayer is prayed and goes back when it is taken back, in silence", async () => {
    await prayed(run(4, "2026-12-11"));
    await openProfile();
    heard = [];
    expect(drawn()).toBe("Prayer streak 🔥_4_days");
    await act(async () => recordCompleted("rem-1"));
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    await act(async () => takeBackCompleted("rem-1", null));
    expect(drawn()).toBe("Prayer streak 🔥_4_days");
    expect(heard).toEqual([]);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it("learns what the account has from another phone", async () => {
    await prayed(run(2));
    await openProfile();
    account.days = run(7);
    await act(async () => syncPrayerDays());
    expect(drawn()).toBe("Prayer streak 🔥_7_days");
  });

  it("lives until 11:59 PM of the day after the last prayer, and goes at midnight by itself", async () => {
    jest.setSystemTime(Date.parse("2026-12-13T04:58:30.000Z")); // 11:58:30 PM on the 12th
    await prayed(run(5, "2026-12-11"));
    await openProfile();
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    await pass(88 * SECOND); // 11:59:58 PM
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    await pass(3 * SECOND);
    expect(line()).toBeNull();
    // Nothing is said of it, and the cursor stays where it is.
    expect(heardHere()).toEqual(["focus:profile-name"]);
  });

  it("stays through midnight when today was prayed", async () => {
    jest.setSystemTime(Date.parse("2026-12-13T04:58:30.000Z"));
    await prayed(run(5));
    await openProfile();
    await pass(5 * MINUTE);
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
  });

  it("is looked at again when the app comes back, its timers asleep meanwhile", async () => {
    await prayed(run(5, "2026-12-11"));
    await openProfile();
    await app("inactive");
    await app("background");
    // The phone slept for a day: no timer ran.
    jest.setSystemTime(NOON + 24 * 60 * MINUTE);
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    await app("active");
    expect(line()).toBeNull();
    // In front it is looked at every minute; away, never.
    mockLooks = 0;
    await pass(3 * MINUTE);
    expect(mockLooks).toBeGreaterThan(2);
    await app("background");
    mockLooks = 0;
    await pass(10 * MINUTE);
    // (Explore's page, behind this tab, is drawn once meanwhile.)
    expect(mockLooks).toBeLessThan(3);
  });

  it("follows the phone's zone and clock within a minute, and at once on coming back", async () => {
    // 11 PM in New York on the 12th, last prayed on the 11th, with the zone of that prayer unknown.
    jest.setSystemTime(Date.parse("2026-12-13T04:00:00.000Z"));
    await prayed(run(5, "2026-12-11"), "u1", null);
    await openProfile();
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    // The phone is set to London, where it is the 13th already.
    mockZone = "Europe/London";
    await pass(MINUTE);
    expect(line()).toBeNull();
    mockZone = "America/New_York";
    await app("background");
    await app("active");
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
  });

  it("a traveller's streak lives by the later of the two midnights", async () => {
    // Prayed on the 11th in Los Angeles; now 3 AM on the 13th in Rome, 6 PM on the 12th there.
    jest.setSystemTime(Date.parse("2026-12-13T02:00:00.000Z"));
    mockZone = "Europe/Rome";
    await prayed(run(5, "2026-12-11"), "u1", "America/Los_Angeles");
    await openProfile();
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    // Midnight in Los Angeles (9 AM in Rome): it ends there too.
    await app("background");
    jest.setSystemTime(Date.parse("2026-12-13T07:59:00.000Z"));
    await app("active");
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    await pass(MINUTE + SECOND);
    expect(line()).toBeNull();
  });
});

type Question = { title: string; body: string; buttons: AlertButton[] };
/** The questions asked (an alert each), newest last. */
function questions(): Question[] {
  return jest.mocked(Alert.alert).mock.calls.map(([title, body, buttons]) => ({
    title: title ?? "",
    body: body ?? "",
    buttons: [...(buttons ?? [])],
  }));
}
const row = () => screen.queryByTestId("erase-streak-row");
const outcome = () =>
  screen.queryByTestId("streak-erased")?.props.accessibilityLabel as string | undefined;

describe("Erase prayer streak", () => {
  beforeEach(() => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  });
  /** Presses the row and answers its question. */
  const press = async (button: "Cancel" | "Erase") => {
    await fireEvent.press(row()!);
    const asked = questions()
      .at(-1)!
      .buttons.find((b) => b.text === button)!;
    await act(async () => asked.onPress?.());
  };

  it("is there only with days to erase, last of the panels, even before the streak shows", async () => {
    await openSettings();
    expect(row()).toBeNull();
    expect(screen.queryByTestId("group-prayer-streak")).toBeNull();
    await prayed(run(9), "someone-else");
    expect(row()).toBeNull();
    // One day, long ago: no streak to show, and a day to erase.
    await prayed(["2026-06-01"]);
    expect(row()!.props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "Erase prayer streak",
    });
    const panels = screen.getByTestId("profile-settings-panels").children as unknown as {
      props: { testID?: string };
    }[];
    expect(panels.at(-1)!.props.testID).toBe("group-prayer-streak");
    expect(panels.at(-2)!.props.testID).toBe("group-help");
  });

  it("asks first, and Cancel leaves everything", async () => {
    await prayed(run(5));
    await openSettings();
    await press("Cancel");
    expect(questions()).toHaveLength(1);
    const { title, body, buttons } = questions()[0]!;
    expect(title).toBe("Erase your prayer streak?");
    expect(body).toBe(
      "This erases the days you prayed, on this device and in your account. This cannot be undone.",
    );
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Erase", "destructive"],
    ]);
    await pass(5 * SECOND);
    expect(store().days).toEqual(run(5));
    expect(account.asked).toEqual([]);
    expect(row()).not.toBeNull();
  });

  it("erases it here and in the account, says so where the row was, and the line is gone", async () => {
    await prayed(run(5));
    const r = await openSettings();
    await press("Erase");
    expect(store()).toMatchObject({ days: [], pending: {}, clear: null, marks: {} });
    expect(account.asked).toEqual([{ clear: true }]);
    expect(account.days).toEqual([]);
    expect(outcome()).toBe("Your prayer streak was erased.");
    expect(row()).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenLastCalledWith("success");
    // The question has closed and the cursor is back on the page: then it goes to the outcome,
    // which says it; once.
    expect(heard).toEqual([]);
    await pass(750);
    expect(heard).toEqual(["focus:streak-erased"]);
    await pass(10 * SECOND);
    expect(heard).toEqual(["focus:streak-erased"]);
    await fireEvent.press(
      within(screen.getByTestId("screen-profile-settings")).getByTestId("header-back"),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    expect(line()).toBeNull();
    // Opened again, there is nothing left to erase, and nothing more to say.
    await fireEvent.press(await screen.findByTestId("profile-settings"));
    await screen.findByTestId("screen-profile-settings");
    expect(screen.queryByTestId("group-prayer-streak")).toBeNull();
  });

  it("offline, it is gone here at once, and it says when the account follows", async () => {
    await prayed(run(5));
    await openSettings();
    account.offline = true;
    await press("Erase");
    expect(store().days).toEqual([]);
    expect(account.days).toEqual(run(5));
    expect(outcome()).toBe(
      "Your prayer streak was erased on this device. It will be erased from your account as soon as this device can reach Via Fidei.",
    );
    // Reached again: the account follows, and so do the words.
    account.offline = false;
    await act(async () => syncPrayerDays());
    expect(account.days).toEqual([]);
    expect(outcome()).toBe("Your prayer streak was erased.");
  });

  it("a slow answer is waited for at most three seconds", async () => {
    await prayed(run(5));
    await openSettings();
    let answer = () => undefined as void;
    account.slow = new Promise((resolve) => (answer = resolve));
    await press("Erase");
    // Gone here already; the row stands while the account is asked, and asks nothing twice.
    expect(store().days).toEqual([]);
    expect(row()).not.toBeNull();
    await fireEvent.press(row()!);
    expect(questions()).toHaveLength(1);
    await pass(2900);
    expect(outcome()).toBeUndefined();
    await pass(100);
    expect(outcome()).toMatch(/^Your prayer streak was erased on this device\./);
    await act(async () => answer());
    expect(outcome()).toBe("Your prayer streak was erased.");
    expect(account.asked).toEqual([{ clear: true }]);
  });

  it("the page left meanwhile, it is erased all the same, and nothing is said elsewhere", async () => {
    await prayed(run(5));
    const r = await openSettings();
    let answer = () => undefined as void;
    account.slow = new Promise((resolve) => (answer = resolve));
    await press("Erase");
    await fireEvent.press(
      within(screen.getByTestId("screen-profile-settings")).getByTestId("header-back"),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    await pass(520);
    heard = [];
    jest.mocked(Haptics.notificationAsync).mockClear();
    await act(async () => answer());
    await pass(5 * SECOND);
    expect(account.days).toEqual([]);
    expect(heard).toEqual([]);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("prayed again, there is a day to erase again", async () => {
    await prayed(run(5));
    await openSettings();
    await press("Erase");
    expect(row()).toBeNull();
    await act(async () => recordCompleted("rem-1"));
    expect(row()).not.toBeNull();
    expect(outcome()).toBeUndefined();
    await press("Erase");
    expect(outcome()).toBe("Your prayer streak was erased.");
    expect(store().days).toEqual([]);
  });

  it("the login ends: the page stays as it was until the landing takes over", async () => {
    await prayed(run(5));
    await renderRouter({
      index: () => (
        <>
          <PrayerStreak />
          <ErasePrayerStreakRow />
        </>
      ),
    });
    await fireEvent.press(row()!);
    // Signed out (the account forgotten, then its days), with the question still open.
    await act(async () => {
      useAccount.setState({ user: null });
      leavePrayerDays();
    });
    expect(store().days).toEqual([]);
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    expect(row()).not.toBeNull();
    await act(async () => questions()[0]!.buttons[1]!.onPress!());
    await pass(10 * MINUTE);
    expect(drawn()).toBe("Prayer streak 🔥_5_days");
    expect(outcome()).toBeUndefined();
    // What she confirmed waits for her next sign-in; nothing is asked in nobody's name.
    expect(store()).toMatchObject({ owner: "u1", clear: { on: TODAY } });
    expect(account.asked).toEqual([]);
    // Someone else signs in: nothing of it is shown to them.
    await act(async () => useAccount.setState({ user: { ...EMMA, id: "u2" } }));
    expect(line()).toBeNull();
    expect(row()).toBeNull();
  });

  it.each(["es", "fr", "it", "de", "pt", "pl", "la", "tl", "vi", "ko", "zh"] as const)(
    "asks and answers in %s",
    async (locale) => {
      const en = (k: string) => translate("en", k as never);
      const here = (k: string) => translate(locale, k as never);
      await prayed(run(5));
      await openSettings();
      await act(async () => useSettings.setState({ locale }));
      expect(row()!.props.accessibilityLabel).toBe(here("streak.erase.row"));
      await fireEvent.press(row()!);
      const { title, body, buttons } = questions()[0]!;
      expect([title, body, buttons[1]!.text]).toEqual(
        ["streak.erase.title", "streak.erase.body", "streak.erase.confirm"].map(here),
      );
      expect(buttons[0]!.text).toBe(here("site:common.cancel"));
      await act(async () => buttons[1]!.onPress!());
      expect(outcome()).toBe(here("streak.erase.done"));
      for (const k of ["row", "title", "body", "confirm", "done", "doneHere"]) {
        expect(here(`streak.erase.${k}`)).not.toBe(en(`streak.erase.${k}`));
      }
    },
  );
});
