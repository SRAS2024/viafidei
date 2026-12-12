/**
 * What was made here and has still to reach the account (src/sync/account.ts, sendWhatWaits): a
 * favorite, a saved reading, a setting, a day of prayer, a goal with an entry of the journal, a
 * milestone and a goal's step, made without internet. They go as soon as the internet is back,
 * with the app left open, at launch and on each return to it, and before the login on this phone
 * ends; nothing is asked when nothing waits.
 */
import { act } from "@testing-library/react-native";

import type { AccountApi, PrayerDaysChange, SettingsPatch } from "@/api/account";
import { refreshGoals, saveGoal, tickStep } from "@/goals/actions";
import { NO_FIELDS } from "@/goals/model";
import { saveJournal } from "@/journal/actions";
import { recordPreset, resetMilestonesForTests } from "@/milestones/actions";
import { MILESTONE_PRESETS } from "@/milestones/model";
import { useAccount } from "@/store/account";
import { forgetFavorites, useFavorites } from "@/store/favorites";
import { forgetGoals, goalsHere, useGoals } from "@/store/goals";
import { forgetJournals, newDraftKey, useJournals } from "@/store/journals";
import { forgetMilestones, useMilestones } from "@/store/milestones";
import { forgetPrayerDays, usePrayerDays } from "@/store/prayerDays";
import { forgetSavedReadings, useSavedReadings } from "@/store/savedReadings";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { resetSync, setAccountApi, startAccountSync, syncNow } from "@/sync/account";

import { MilestonesServer } from "./milestonesServer";
import { GoalsServer, OFFLINE } from "./support/goals-server";
import { internet } from "./support/network";

const EMMA = {
  id: "u-emma",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
};
const TODAY = "2026-12-12";

let mockGoals: GoalsServer;
let mockMilestones: MilestonesServer;
/** Everything the account was asked, in order; the internet, there or not. */
let mockAsked: string[];
let online: boolean;
const ask = async <T>(what: string, answer: () => T): Promise<T> => {
  mockAsked.push(what);
  if (!online) throw OFFLINE;
  return answer();
};
const days = new Set<string>();
const mockAccount = {
  settings: () => ask("settings", () => null),
  patchSettings: (p: SettingsPatch) => ask(`settings theme=${p.theme}`, () => null),
  favorites: () =>
    ask("favorites", () =>
      mockAsked
        .filter((a) => a.startsWith("favorite put"))
        .map((a) => a.split(" ")[2]!)
        .map((slug) => ({ item: { id: slug, type: "prayer", slug, title: slug }, savedAt: TODAY })),
    ),
  putFavorite: (_t: string, slug: string) => ask(`favorite put ${slug}`, () => null),
  deleteFavorite: (_t: string, slug: string) => ask(`favorite delete ${slug}`, () => null),
  savedReadings: () =>
    ask("readings", () =>
      useSavedReadings.getState().items.map(({ date, church, mass, variant, title, savedAt }) => ({
        ...{ date, church, mass, variant, title, savedAt },
      })),
    ),
  putSavedReading: (r: { date: string }) => ask(`reading put ${r.date}`, () => null),
  deleteSavedReading: (r: { date: string }) => ask(`reading delete ${r.date}`, () => null),
  prayerDays: () => ask("days", () => [...days]),
  changePrayerDays: (c: PrayerDaysChange) =>
    ask(`days ${JSON.stringify(c)}`, () => {
      for (const d of c.add ?? []) days.add(d);
      return [...days];
    }),
  logout: () => ask("logout", () => undefined),
  logoutAll: () => ask("logout of every device", () => undefined),
} as unknown as AccountApi;

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("@/api/index", () => ({
  getApiClient: () => ({
    send: async (method: string, url: string, body?: unknown) => {
      if (method !== "GET") mockAsked.push(`${method} ${url}`);
      const server = url.startsWith("/me/milestones") ? mockMilestones : mockGoals;
      return server.send(method, url, body);
    },
  }),
  getAccountApi: () => mockAccount,
  getSession: () => ({ signedIn: async () => true }),
  setOnSignedOut: () => undefined,
}));

// eslint-disable-next-line import/first
import { signOut, signOutEverywhere } from "@/account";

let stop: () => void;
const settle = (ms = 1500) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(`${TODAY}T15:00:00Z`) });
  mockAsked = [];
  online = true;
  days.clear();
  mockMilestones = new MilestonesServer();
  mockGoals = new GoalsServer();
  mockGoals.add({
    id: "g1",
    title: "Fast",
    checklist: [{ id: "s1", label: "Friday", isCompleted: false }],
  });
  useSettings.setState({ ...DEFAULT_SETTINGS });
  forgetFavorites();
  forgetSavedReadings();
  forgetPrayerDays();
  forgetGoals();
  forgetJournals();
  forgetMilestones();
  resetMilestonesForTests();
  resetSync();
  setAccountApi(mockAccount);
  useAccount.setState({
    user: EMMA,
    previous: null,
    agreementRequired: false,
    syncedUserId: EMMA.id,
    settingsUserId: EMMA.id,
  });
  usePrayerDays.setState({ owner: EMMA.id });
  stop = startAccountSync();
  await act(async () => void (await refreshGoals("current")));
  await settle();
});
afterEach(() => {
  stop();
  useAccount.setState({ user: null, previous: null, agreementRequired: false });
  jest.useRealTimers();
});

/** The internet goes, and one of everything is made here; each was tried, and waits. */
async function makeEverythingOffline() {
  online = false;
  mockGoals.down = mockMilestones.down = OFFLINE;
  await internet(false);
  await act(async () => {
    useSettings.getState().setAppearance("dark");
    useFavorites
      .getState()
      .toggle({ id: "f1", type: "prayer", slug: "hail-mary", title: "Hail Mary" });
    useSavedReadings.getState().save(
      {
        date: TODAY,
        church: "roman",
        mass: null,
        variant: null,
        title: "Saturday of the Second Week of Advent",
      },
      EMMA.id,
    );
    usePrayerDays.getState().record(EMMA.id, {
      today: TODAY,
      days: [TODAY],
      evidence: "rem-1",
      zone: "America/New_York",
    });
    tickStep("g1", "s1", true);
    await recordPreset(MILESTONE_PRESETS.sacrament[0]!);
    const fields = { ...NO_FIELDS, title: "Pray the Rosary" };
    await saveGoal({ fields, opened: NO_FIELDS, goal: null, id: null, completed: false });
    const { id: goalId } = goalsHere(useGoals.getState()).current[0]!;
    const opened = { title: "", body: "", date: TODAY };
    await saveJournal({
      ...{ fields: { ...opened, title: "Day one" }, opened, entry: null, id: null },
      ...{ goalId, key: newDraftKey(goalId) },
    });
  });
  await settle();
  expect(waiting()).toEqual(ONE_OF_EACH);
  online = true;
  mockGoals.down = mockMilestones.down = null;
  mockAsked = [];
}
const waiting = () => [
  useFavorites.getState().pending.length,
  useSavedReadings.getState().pending.length,
  Object.keys(usePrayerDays.getState().pending).length,
  useGoals.getState().ticks.length,
  useGoals.getState().waiting.length,
  useJournals.getState().waiting.length,
  useMilestones.getState().waiting.length,
];
const ONE_OF_EACH = [1, 1, 1, 1, 1, 1, 1];
const NOTHING = [0, 0, 0, 0, 0, 0, 0];
/** What was told to the account (its questions left out). */
const told = () => mockAsked.filter((a) => a.includes(" ")).sort();
/** What was written, in the order it goes: an entry is about a goal that is there already. */
const WORDS = ["POST /me/goals", "POST /me/journal", "POST /me/milestones"];
const EVERYTHING = [
  "PATCH /me/goals/g1/checklist/s1",
  ...WORDS.toSorted(),
  `days {"add":["${TODAY}"]}`,
  "favorite put hail-mary",
  `reading put ${TODAY}`,
  "settings theme=dark",
];

describe("the internet is back, with the app left open", () => {
  it("everything that waits goes at once, each thing once", async () => {
    await makeEverythingOffline();
    await internet(true);
    await settle();
    expect(told()).toEqual(EVERYTHING);
    expect(waiting()).toEqual(NOTHING);
    expect(mockAsked.filter((a) => WORDS.includes(a))).toEqual(WORDS);
    expect(mockGoals.entries).toMatchObject([{ title: "Day one", goalId: mockGoals.rows[1]!.id }]);
    expect(mockMilestones.items).toMatchObject([{ slug: "baptism" }]);
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["hail-mary"]);
    expect(mockGoals.goal("g1")!.checklist[0]!.isCompleted).toBe(true);
  });

  it("a change of the signal is not its coming back, and nothing is asked when nothing waits", async () => {
    await internet(true);
    mockAsked = [];
    await internet(true);
    await internet(false);
    await internet(true);
    await settle();
    expect(mockAsked).toEqual([]);
    // What could not go for another reason is not sent again at every change of the signal.
    online = false;
    await act(async () => useSettings.getState().setAppearance("dark"));
    await settle();
    expect(told()).toEqual(["settings theme=dark"]);
    await internet(true);
    await internet(true);
    await settle();
    expect(told()).toEqual(["settings theme=dark"]);
  });

  it("while the Terms & Conditions wait for her, only what needs no acceptance goes", async () => {
    await makeEverythingOffline();
    useAccount.getState().setAgreementRequired(true);
    await internet(true);
    await settle();
    expect(told()).toEqual([]);
    expect(waiting()).toEqual(ONE_OF_EACH);
  });

  it("at launch, and on each return to the app, what was written goes in the same order", async () => {
    await makeEverythingOffline();
    await act(async () => syncNow());
    await settle();
    expect(mockAsked.filter((a) => WORDS.includes(a))).toEqual(WORDS);
    expect(waiting()).toEqual(NOTHING);
    mockAsked = [];
    await act(async () => syncNow());
    await settle();
    expect(told()).toEqual([]);
  });
});

describe("before the login on this phone ends", () => {
  it.each([
    ["Log out", () => signOut(), "logout"],
    ["Log out of every device", () => signOutEverywhere(), "logout of every device"],
  ])("%s: everything that waits goes first", async (_name, leave, last) => {
    await makeEverythingOffline();
    await act(async () => void (await leave()));
    expect(told().filter((a) => a !== last)).toEqual(EVERYTHING);
    expect(mockAsked.at(-1)).toBe(last);
    expect(useAccount.getState().user).toBeNull();
  });

  it("a setting changed at the last moment goes too, and nothing is sent after", async () => {
    await act(async () => useSettings.getState().setAppearance("dark"));
    await act(async () => signOut());
    await settle();
    expect(told()).toEqual(["settings theme=dark"]);
    expect(mockAsked.at(-1)).toBe("logout");
  });
});
