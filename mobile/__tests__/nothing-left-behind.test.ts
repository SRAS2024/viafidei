/**
 * What is a member's leaves the phone's stores with them, and what only this phone has lies on
 * their shelf alone (src/account/shelf.ts). Every store that is kept on the phone is filled with
 * words of Emma's, then her login ends here, another member signs in, she comes back, or her
 * account is deleted; what is looked at afterwards is the phone's storage itself, and what is in
 * memory. A store added later that keeps a member's words has to be filled here too (the first
 * test), and what of it exists only here has to come back with her (the one after the next
 * member's).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act } from "@testing-library/react-native";

import type { AccountApi } from "@/api/account";
import { ApiError } from "@/api/errors";
import { useCompletions } from "@/inbox/completions";
import { useInbox } from "@/inbox/store";
import { useParishWeb } from "@/parish/web/memory";
import { useAccount } from "@/store/account";
import { forgetFavorites, useFavorites } from "@/store/favorites";
import { forgetGoals, useGoals } from "@/store/goals";
import { forgetJournals, useJournals } from "@/store/journals";
import { useLists } from "@/store/lists";
import { forgetMilestones, useMilestones } from "@/store/milestones";
import { setOwner, whenKept } from "@/store/phone";
import { forgetPrayerDays, usePrayerDays } from "@/store/prayerDays";
import { addDays } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { useReminders } from "@/store/reminders";
import { forgetSavedReadings, readingKey, useSavedReadings } from "@/store/savedReadings";
import { useSettings } from "@/store/settings";
import { forgetSupport, useSupport } from "@/store/support";
import { useTerms } from "@/store/terms";
import { setAccountApi, startAccountSync } from "@/sync/account";

const EMMA = {
  id: "u-emma-words",
  email: "emma-words@example.com",
  firstName: "Emma-words",
  lastName: "Dawson-words",
  emailVerified: true,
};
const MARCUS = {
  id: "u-marcus",
  email: "marcus.bryan@example.com",
  firstName: "Marcus",
  lastName: "Bryan",
  emailVerified: true,
};
const AT = "2026-12-12T08:00:00.000Z";
const TODAY = todayHere();
const YESTERDAY = addDays(TODAY, -1);
const REF = { date: TODAY, church: "roman-catholic", mass: null, variant: null };
const HER_READING = { ...REF, title: "reading-words", savedAt: AT };
/** One that her account has, and that never waits here. */
const SAVED_LONG_AGO = { ...REF, date: YESTERDAY, title: "yesterday-words", savedAt: AT };

/** What an account has: Emma's, or nothing. */
const hers = <T>(has: T[]): T[] => (useAccount.getState().user?.id === EMMA.id ? has : []);
let mockOnline: boolean;
const mockAnswer = async <T>(value: T): Promise<T> => {
  if (!mockOnline) throw new ApiError("offline", 0);
  return value;
};
const mockApi = {
  agreement: () => mockAnswer(null),
  login: async (email: string) => ({
    user: email === EMMA.email ? EMMA : MARCUS,
    agreement: null,
  }),
  // Whatever the server answers, or without an answer, it is over (logging-out.test.ts).
  logout: async () => undefined,
  logoutAll: () => mockAnswer(undefined),
  deleteAccount: () => mockAnswer(undefined),
  settings: () => mockAnswer(null),
  patchSettings: () => mockAnswer(null),
  // The account has what the phone has of Emma's; Marcus's account is empty.
  favorites: () =>
    mockAnswer(
      hers([
        {
          ...{ favoriteId: "f1", savedAt: AT },
          item: { id: "f1", type: "prayer", slug: "favorite-words", title: "Favorite-words" },
        },
      ]),
    ),
  putFavorite: () => mockAnswer(null),
  deleteFavorite: () => mockAnswer(null),
  savedReadings: () => mockAnswer(hers([HER_READING, SAVED_LONG_AGO])),
  putSavedReading: () => mockAnswer(null),
  deleteSavedReading: () => mockAnswer(null),
  prayerDays: () => mockAnswer(hers([TODAY, YESTERDAY])),
  changePrayerDays: () => mockAnswer(hers([TODAY, YESTERDAY])),
} as unknown as AccountApi;

/** Emma's goal as the server has it once her step is ticked there. */
const mockGoal = {
  ...{ id: "g1-words", title: "goal-words", description: null, status: "active", dueDate: null },
  ...{ completedAt: null, createdAt: "2026-12-12T08:00:00.000Z" },
  updatedAt: "2026-12-12T08:00:00.000Z",
  checklist: [{ id: "s1", label: "step-words", isCompleted: true }],
};

jest.mock("@/api/index", () => ({
  getApiClient: () => ({
    send: (method: string) =>
      mockAnswer(method === "PATCH" ? { goal: mockGoal } : { items: [], page: { count: 1 } }),
  }),
  getAccountApi: () => mockApi,
  getSession: () => ({ signedIn: async () => true, whose: async () => null }),
  setOnSignedOut: () => undefined,
}));

// eslint-disable-next-line import/first
import { deleteAccount, signIn, signOut, signOutEverywhere } from "@/account";
// eslint-disable-next-line import/first
import { forgetShelf } from "@/account/shelf";

/** Every word of Emma's holds "words", so nothing of hers can be missed by its wording. */
const HERS = /words/;

/** What each store keeps of a member, filled with Emma's. */
const FILL: Record<string, () => void> = {
  "viafidei-account": () =>
    useAccount.setState({
      user: EMMA,
      agreementRequired: false,
      syncedUserId: EMMA.id,
      settingsUserId: EMMA.id,
      previous: null,
      emailUnsentFor: EMMA.id,
    }),
  "viafidei-journals": () =>
    useJournals.setState({
      owner: EMMA.id,
      fetched: true,
      entries: [
        {
          ...{ id: "j1", title: "title-words", body: "body-words", date: TODAY, goalId: null },
          ...{ createdAt: AT, updatedAt: AT, isFavorite: true },
        },
      ],
      drafts: { new: { title: "draft-words", body: "unsaved-words", date: TODAY, opened: null } },
      waiting: [
        {
          ...{ id: "j2", base: null, at: AT, sent: [], why: "server", goalId: null },
          fields: { title: "offline-words", body: "retreat-words", date: TODAY },
        },
      ],
      gone: ["j3-words"],
    }),
  "viafidei-goals": () =>
    useGoals.setState({
      owner: EMMA.id,
      current: [
        {
          ...{ id: "g1", title: "goal-words", description: "why-words", status: "active" },
          ...{ dueDate: null, completedAt: null, createdAt: AT, updatedAt: AT },
          checklist: [{ id: "s1", label: "step-words", isCompleted: false }],
        } as never,
      ],
      completed: [],
      fetched: { current: true, completed: true },
      drafts: {
        g1: {
          fields: { title: "changed-words", description: "", dueDate: null },
          opened: { title: "goal-words", description: "", dueDate: null },
        },
      },
      steps: { g1: "new-step-words" },
      waiting: [
        {
          ...{ id: "g2", base: null, at: AT, sent: [], why: null },
          ...{ completed: false, finishing: false },
          fields: { title: "new-goal-words", description: null, dueDate: null },
        },
      ],
      waitingSteps: [
        {
          ...{ id: "s2", goalId: "g1", goalTitle: "goal-words", label: "offline-step-words" },
          ...{ isCompleted: false, at: AT, sent: false, why: null },
        },
      ],
      gone: [{ id: "g3-words", goalId: null, completed: false }],
      ticks: [{ goalId: "g1-words", stepId: "s1", isCompleted: true }],
    }),
  "viafidei-milestones": () =>
    useMilestones.setState({
      owner: EMMA.id,
      fetched: true,
      items: [
        {
          ...{ id: "m1", slug: "personal-1", tier: "personal", title: "milestone-words" },
          ...{ description: "told-words", createdAt: AT },
        } as never,
      ],
      drafts: { new: { title: "unsaved-words", description: "" } },
      waiting: [
        {
          ...{ id: "personal-2", tier: "personal", title: "recorded-words", description: null },
          ...{ at: AT, sent: false, why: null },
        },
      ],
      gone: ["personal-3-words"],
    }),
  "viafidei-support": () => {
    const typed = { name: "", email: "", subject: "bells-words", message: "ring-words" };
    useSupport.setState({ owner: EMMA.id, typed, sent: { id: "c".repeat(33), words: typed } });
  },
  "viafidei-saved-readings": () =>
    useSavedReadings.setState({
      owner: EMMA.id,
      items: [HER_READING as never, SAVED_LONG_AGO as never],
      pending: [{ op: "put", key: readingKey(REF), ref: REF, title: "day-words" }],
    }),
  "viafidei-prayer-days": () =>
    usePrayerDays.setState({
      owner: EMMA.id,
      days: [TODAY, YESTERDAY],
      pending: {},
      clear: null,
      lastZone: "Zone/words",
      marks: {
        [TODAY]: { evidence: ["prayer:evidence-words"], added: [TODAY], zoneBefore: null },
      },
    }),
  "viafidei-completions": () =>
    useCompletions.setState({ items: [{ id: "prayer-words", date: TODAY, at: AT }] }),
  "viafidei-inbox": () =>
    useInbox.setState({
      entries: [
        { id: "n1", kind: "prayer", title: "bell-words", url: "/prayers/x", firedAt: AT } as never,
      ],
    }),
  "viafidei-favorites": () =>
    useFavorites.setState({
      items: [
        { id: "f1", type: "prayer", slug: "favorite-words", title: "Favorite-words", savedAt: AT },
      ],
      pending: [],
      synced: ["prayer:favorite-words"],
    }),
  "viafidei-reminders": () =>
    useReminders.setState({
      items: [
        ...useReminders.getState().items,
        {
          ...{ id: "r-1", kind: "prayer", enabled: true, hour: 7, minute: 0 },
          ...{ repeat: { kind: "daily" } },
          prayer: { type: "prayer", slug: "reminder-words", title: "Reminder-words" },
        } as never,
      ],
    }),
  "viafidei-settings": () =>
    useSettings.setState({
      myParish: {
        ...{ id: "p1", slug: "parish-words", title: "Parish-words", designationLabel: "Parish" },
        ...{ place: "Chicago", country: "United States", url: "https://etviafidei.com/parishes/x" },
      },
    }),
  "viafidei-terms": () =>
    useTerms.setState({
      told: [{ userId: EMMA.id, version: "1" }],
      agreed: [{ userId: EMMA.id, version: "1" }],
    }),
  // 1.5: what this phone remembers of My Parish's website (it follows the parish: after the
  // parish in this list, as the parish is set first).
  "viafidei-parish-web": () =>
    useParishWeb.setState({
      parish: "p1",
      shown: { url: "https://parish-web-words.example/", at: Date.parse(AT) },
      failures: [
        {
          ...{ at: Date.parse(AT), last: Date.parse(AT), times: 1 },
          ...{ host: "parish-web-words.example", kind: "unreachable", why: "HTTP 503" },
        },
      ],
    }),
};
/** The one place where what only this phone has of hers lies while she is not signed in here. */
const HER_SHELF = `viafidei-shelf.${EMMA.id}`;
/** Public content and the phone's own: nothing in them says who the member is. */
const NOT_A_MEMBERS = ["viafidei-hours", "viafidei-downloads"];

const STORES = [
  ...[useAccount, useJournals, useGoals, useMilestones, useSavedReadings, usePrayerDays],
  ...[useCompletions, useInbox, useFavorites, useReminders, useSettings, useTerms, useSupport],
  useParishWeb,
];

/** What is in the phone's storage once it has what the app holds: [name, text]. */
async function phone(): Promise<Record<string, string>> {
  await act(async () => whenKept(STORES));
  await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  const keys = await AsyncStorage.getAllKeys();
  const rows = await AsyncStorage.multiGet(keys);
  return Object.fromEntries(rows.map(([k, v]) => [k, v ?? ""]));
}
const holding = (kept: Record<string, string>) =>
  Object.keys(kept)
    .filter((k) => HERS.test(kept[k]!))
    .sort();

/** What the running app has in memory of a member's own pages. */
const inMemory = () => JSON.stringify([...STORES, useLists].map((store) => store.getState()));

let stopSync: () => void;
beforeEach(async () => {
  mockOnline = true;
  useAccount.setState({ user: null, previous: null });
  forgetGoals();
  forgetJournals();
  forgetMilestones();
  forgetSupport();
  forgetSavedReadings();
  forgetPrayerDays();
  forgetFavorites();
  for (const { id } of [EMMA, MARCUS]) await forgetShelf(id);
  useLists.setState({ lists: { prayers: { filter: null, q: "search-words" } } });
  setAccountApi(mockApi);
  stopSync = startAccountSync();
  await act(async () => {
    for (const fill of Object.values(FILL)) fill();
    // As her login had said of what stays when she leaves (src/account/door.ts).
    setOwner([useFavorites, useSettings, useReminders, useInbox, useCompletions], EMMA.id);
  });
  // Filled for the test, not changed by the member: no setting is on its way to the account.
  useAccount.getState().setUnsent(null);
});
afterEach(() => stopSync());

it("every store that the phone keeps is filled here, or keeps nothing of a member", async () => {
  expect(holding(await phone())).toEqual(Object.keys(FILL).sort());
  // The names every store is kept under, read from the code (store-names.test.ts has them too).
  const { readdirSync, readFileSync } = jest.requireActual<typeof import("fs")>("fs");
  const { join } = jest.requireActual<typeof import("path")>("path");
  const src = join(__dirname, "..", "src");
  const names = (readdirSync(src, { recursive: true }) as string[])
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => readFileSync(join(src, f), "utf8"))
    .filter((code) => code.includes("persist("))
    .flatMap((code) => [...code.matchAll(/"(viafidei-[a-z-]+)"/g)].map((m) => m[1]!))
    .filter((name) => name !== "viafidei-fresh-install");
  expect([...new Set(names)].filter((n) => !NOT_A_MEMBERS.includes(n)).sort()).toEqual(
    Object.keys(FILL).sort(),
  );
});

/** Without internet: a step ticked and a reading saved, and then Log out. */
async function leaveOffline() {
  mockOnline = false;
  FILL["viafidei-goals"]!();
  FILL["viafidei-saved-readings"]!();
  await signOut();
}

describe.each([
  ["Log out", () => signOut(), false],
  ["Log out without internet", leaveOffline, true],
  ["Log out of every device", () => signOutEverywhere(), false],
])("%s", (_name, leave, waits) => {
  it("takes everything that only the member may read off the phone", async () => {
    await act(async () => void (await leave()));
    // What stays is what the app says: the favorites, the parish (and what this phone knows of
    // its website) and this phone's reminders with what they rang; and, for the same member
    // only, whose that is.
    const kept = await phone();
    expect(holding(kept)).toEqual(
      [
        "viafidei-account",
        "viafidei-completions",
        "viafidei-favorites",
        "viafidei-inbox",
        "viafidei-parish-web",
        "viafidei-reminders",
        "viafidei-settings",
        "viafidei-terms",
        HER_SHELF,
      ].sort(),
    );
    // The stores of her own pages are as on a phone nobody has used.
    const state = (name: string) => JSON.parse(kept[name]!).state as Record<string, unknown>;
    expect(state("viafidei-goals")).toEqual({
      ...{ owner: null, ticks: [], current: [], completed: [], drafts: {} },
      ...{ steps: {}, waiting: [], waitingSteps: [], gone: [] },
      fetched: { current: false, completed: false },
    });
    expect(state("viafidei-saved-readings")).toEqual({ owner: null, items: [], pending: [] });
    expect(usePrayerDays.getState()).toMatchObject({ days: [], pending: {}, marks: {} });
    for (const gone of [
      ...["title-words", "goal-words", "milestone-words", "reading-words", "yesterday-words"],
      ...["draft-words", "unsaved-words", "changed-words", "day-words", "evidence-words"],
      ...["bells-words", "ring-words"],
    ]) {
      expect(inMemory()).not.toContain(gone);
    }
    // On the shelf is what only this phone has, and nothing the account gives back by itself.
    const shelf = kept[HER_SHELF]!;
    for (const typed of [
      ...["draft-words", "unsaved-words", "changed-words", "new-step-words"],
      ...["bells-words", "ring-words"],
    ])
      expect(shelf).toContain(typed);
    expect(shelf.includes('"stepId":"s1"')).toBe(waits);
    expect(shelf.includes("day-words")).toBe(waits);
    // (What an edit began with goes along: newer words are told by that.)
    for (const inAccount of ["title-words", "milestone-words", "yesterday-words"])
      expect(shelf).not.toContain(inAccount);
    // Of the account itself: which one it was, never its name or address.
    for (const gone of ["emma-words@", "Emma-words", "Dawson-words"]) {
      expect(Object.values(kept).join()).not.toContain(gone);
    }
  });

  it("and the next member finds nothing of the last one's", async () => {
    await act(async () => void (await leave()));
    mockOnline = true;
    await act(async () => void (await signIn(MARCUS.email, "a-password")));
    const kept = await phone();
    expect(holding(kept)).toEqual(
      // Her shelf, and which accounts were told of the new Terms & Conditions and have an email
      // to wait for, by id only.
      ["viafidei-account", HER_SHELF, "viafidei-terms"],
    );
    for (const name of ["viafidei-account", "viafidei-terms"])
      expect(kept[name]!.replaceAll(EMMA.id, "")).not.toMatch(HERS);
    expect(useAccount.getState()).toMatchObject({ user: { id: MARCUS.id }, previous: null });
    expect(inMemory().replaceAll(EMMA.id, "")).not.toMatch(HERS);
    expect(useSettings.getState().myParish).toBeNull();
  });

  it("and when she logs in here again after that, what only this phone had is hers again", async () => {
    await act(async () => void (await leave()));
    mockOnline = true;
    await act(async () => void (await signIn(MARCUS.email, "a-password")));
    await act(async () => void (await signOut()));
    await act(async () => void (await signIn(EMMA.email, "a-password")));
    const kept = await phone();
    const here = inMemory();
    for (const words of [
      ...["draft-words", "unsaved-words", "changed-words", "new-step-words", "evidence-words"],
      ...["prayer-words", "bell-words", "favorite-words", "reminder-words", "parish-words"],
      ...["bells-words", "ring-words"],
    ]) {
      expect(here).toContain(words);
      expect(Object.values(kept).join()).toContain(words);
    }
    expect(kept[HER_SHELF]).toBeUndefined();
  });
});

it("Delete account: no word of the member's is left anywhere on the phone", async () => {
  await act(async () => void (await deleteAccount("a-password")));
  const kept = await phone();
  expect(holding(kept)).toEqual([]);
  expect(Object.keys(kept).join()).not.toMatch(HERS);
  expect(inMemory()).not.toMatch(HERS);
});
