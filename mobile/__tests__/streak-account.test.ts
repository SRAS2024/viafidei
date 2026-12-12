/**
 * The prayer streak and the account (1.4, design D6): the days prayed follow the member through
 * Log out, signing in again and a new phone, never reach anyone else's account, and leave the
 * phone with a deleted one, as do the Prayed marks and the bell's list
 * (src/account/index.ts, src/account/shelf.ts, src/sync/prayerDays.ts).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

import { forgetShelf, type Part } from "@/account/shelf";
import type { AccountApi, PrayerDaysChange } from "@/api/account";
import { ApiError } from "@/api/errors";
import { forgetCompletions, isDone, useCompletions } from "@/inbox/completions";
import { checkInbox, startInbox } from "@/inbox/feed";
import { completeSession } from "@/inbox/session";
import { useInbox, type InboxEntry } from "@/inbox/store";
import { addDays } from "@/reminders/model";
import { useAccount } from "@/store/account";
import { forgetPrayerDays, PRAYER_DAYS_STORAGE_KEY, usePrayerDays } from "@/store/prayerDays";
import { hourReminders, useReminders } from "@/store/reminders";
import { streakHere } from "@/streak/useStreak";
import { setAccountApi, syncPrayerDays } from "@/sync/account";

const mockEmma = {
  id: "u-emma",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
};
const mockMarcus = {
  id: "u-marcus",
  email: "marcus.bryan@example.com",
  firstName: "Marcus",
  lastName: "Bryan",
  emailVerified: true,
};

/** The website: each account's days, whose session this phone has, and what it was asked. */
const site = {
  days: {} as Record<string, string[]>,
  who: null as string | null,
  /** "silent": it does not answer, and the app gives the request up after 15 seconds. */
  network: "up" as "up" | "offline" | "silent",
  asked: [] as string[],
};
const reach = async () => {
  if (site.network === "up") return;
  if (site.network === "silent") await new Promise((gone) => setTimeout(gone, 15_000));
  throw new ApiError("offline", 0);
};
const mine = () => {
  if (!site.who) throw new ApiError("unauthorized", 401, { reason: "invalid_token" });
  return (site.days[site.who] ??= []);
};
const mockApi = {
  agreement: async () => null,
  login: async (email: string) => {
    const user = email === mockEmma.email ? mockEmma : mockMarcus;
    site.who = user.id;
    return { user, agreement: null };
  },
  register: async () => {
    site.who = mockMarcus.id;
    return { user: mockMarcus, tokens: {}, agreement: null };
  },
  logout: async () => {
    site.asked.push(`logout ${site.who}`);
    await reach();
    site.who = null;
  },
  logoutAll: async () => {
    site.asked.push(`logout of every device ${site.who}`);
    await reach();
    site.who = null;
  },
  deleteAccount: async (password: string) => {
    if (password !== "correct horse") {
      throw new ApiError("unauthorized", 401, { reason: "wrong_password" });
    }
    site.asked.push(`delete ${site.who}`);
    delete site.days[site.who!];
    site.who = null;
  },
  me: async () => ({
    user: site.who === mockEmma.id ? mockEmma : mockMarcus,
    agreement: { required: false },
  }),
  settings: async () => null,
  patchSettings: async () => null,
  favorites: async () => [],
  savedReadings: async () => [],
  prayerDays: async () => {
    site.asked.push(`days of ${site.who}`);
    await reach();
    return [...mine()];
  },
  changePrayerDays: async (c: PrayerDaysChange) => {
    site.asked.push(`${site.who} ${JSON.stringify(c)}`);
    await reach();
    const kept = new Set(c.clear ? [] : mine());
    for (const d of c.remove ?? []) kept.delete(d);
    for (const d of c.add ?? []) kept.add(d);
    return [...(site.days[site.who!] = [...kept].sort().reverse())];
  },
} as unknown as AccountApi;

let mockEnded: () => void = () => undefined;
jest.mock("@/api", () => ({
  getAccountApi: () => mockApi,
  getSession: () => ({ signedIn: async () => true, whose: async () => site.who }),
  setOnSignedOut: (f: () => void) => (mockEnded = f),
}));
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useFocusEffect: () => undefined,
}));
let mockZone = "America/New_York";
jest.mock("@/screens/time", () => ({
  ...jest.requireActual<object>("@/screens/time"),
  deviceTimeZone: () => mockZone,
}));

// eslint-disable-next-line import/first
import {
  bootAccount,
  deleteAccount,
  resetBootForTests,
  sendWaiting,
  signIn,
  signOut,
  signOutEverywhere,
  signUp,
} from "@/account";

/** Saturday 12 December 2026, noon in New York. */
const NOON = Date.parse("2026-12-12T17:00:00.000Z");
const TODAY = "2026-12-12";
/** The `n` days before today, newest first. */
const before = (n: number) => Array.from({ length: n }, (_, i) => addDays(TODAY, -1 - i));

const store = () => usePrayerDays.getState();
/** What lies on the shelf of `id` on this phone. */
async function onShelf(id: string): Promise<Part[]> {
  const kept = await AsyncStorage.getItem(`viafidei-shelf.${id}`);
  return kept ? (JSON.parse(kept) as { parts: { part: Part }[] }).parts.map((p) => p.part) : [];
}
const shown = () => streakHere(useAccount.getState().user?.id ?? null);
const marked = (id: string) => isDone(useCompletions.getState().items, id, TODAY);
/** Lets every request that was started be answered. */
const settle = () => jest.advanceTimersByTimeAsync(2000);
const in_ = async (who: typeof mockEmma) => {
  await signIn(who.email, "correct horse");
  await settle();
};
const create = async () => {
  await signUp({
    email: mockMarcus.email,
    password: "Correct-horse-1",
    firstName: "Marcus",
    lastName: "Bryan",
    registrationToken: "t",
    agreement: null,
    birth: { month: 3, year: 1996, parentConsent: false },
  });
  await settle();
};

/** Emma is signed in here, with four days prayed that her account has. */
async function emmaWithFourDays() {
  site.days[mockEmma.id] = before(4);
  await in_(mockEmma);
  expect(shown()).toBe(4);
  site.asked = [];
}

beforeAll(async () => {
  await usePrayerDays.persist.rehydrate();
  // As the launch does.
  setAccountApi(mockApi);
});
beforeEach(async () => {
  jest.useFakeTimers({ now: NOON });
  for (const { id } of [mockEmma, mockMarcus]) await forgetShelf(id);
  mockZone = "America/New_York";
  Object.assign(site, { days: {}, who: null, network: "up", asked: [] });
  useAccount.setState({ user: null, agreementRequired: false, syncedUserId: null, previous: null });
  forgetCompletions();
  useInbox.setState({ entries: [], checkedAt: null });
  useReminders.setState({ items: hourReminders() });
  forgetPrayerDays();
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe("Log out", () => {
  it("sends the days the account has not heard of, then signs out, and they leave the phone", async () => {
    await emmaWithFourDays();
    completeSession("rem-1");
    expect(shown()).toBe(5);
    await signOut();
    expect(site.asked).toEqual([`u-emma {"add":["${TODAY}"]}`, "logout u-emma"]);
    expect(site.days[mockEmma.id]).toEqual([TODAY, ...before(4)]);
    expect(useAccount.getState().user).toBeNull();
    expect(store()).toMatchObject({ days: [], pending: {}, clear: null });
  });

  it("Log out of every device sends them first too", async () => {
    await emmaWithFourDays();
    completeSession("rem-1");
    expect(await signOutEverywhere()).toBe(true);
    expect(site.asked).toEqual([`u-emma {"add":["${TODAY}"]}`, "logout of every device u-emma"]);
    expect(site.days[mockEmma.id]).toEqual([TODAY, ...before(4)]);
    expect(store()).toMatchObject({ days: [], pending: {}, clear: null });
  });

  it("asks nothing more when the account has them all", async () => {
    await emmaWithFourDays();
    await signOut();
    expect(site.asked).toEqual(["logout u-emma"]);
    expect(store().days).toEqual([]);
  });

  it("offline, what was not sent waits on her shelf, and only that", async () => {
    await emmaWithFourDays();
    site.network = "offline";
    completeSession("rem-1");
    await expect(signOut()).rejects.toBeInstanceOf(ApiError);
    expect(useAccount.getState().user).toBeNull();
    const [kept, ...more] = await onShelf(mockEmma.id);
    expect(kept!.prayerDays!.pending).toEqual({ [TODAY]: { op: "add", sent: true } });
    expect(more).toEqual([]);
    // No day of hers stays where a page could show it, and no streak is nobody's.
    expect(store()).toMatchObject({ owner: null, days: [], pending: {}, marks: {} });
    expect(shown()).toBe(0);
  });

  it("a website that does not answer holds it up for two seconds and no longer", async () => {
    await emmaWithFourDays();
    site.network = "silent";
    completeSession("rem-1");
    let sent = false;
    void sendWaiting().then(() => (sent = true));
    await jest.advanceTimersByTimeAsync(1900);
    expect(sent).toBe(false);
    await jest.advanceTimersByTimeAsync(100);
    expect(sent).toBe(true);
    // The day still waits here, and goes with the next try.
    expect(store().pending[TODAY]).toMatchObject({ op: "add" });
    site.network = "up";
    await jest.advanceTimersByTimeAsync(16_000);
    expect(site.days[mockEmma.id]).toEqual([TODAY, ...before(4)]);
    expect(store().pending).toEqual({});
  });

  it("while the Agreement waits, no prayer is sent and nothing is waited for", async () => {
    await emmaWithFourDays();
    useAccount.getState().setAgreementRequired(true);
    completeSession("rem-1");
    await signOut();
    expect(site.asked).toEqual(["logout u-emma"]);
    expect((await onShelf(mockEmma.id))[0]!.prayerDays!.pending).toEqual({
      [TODAY]: { op: "add" },
    });
    expect(store()).toMatchObject({ owner: null, days: [] });
  });

  it("an erase that waited goes with it", async () => {
    await emmaWithFourDays();
    store().erase("u-emma", TODAY);
    await signOut();
    expect(site.asked).toEqual(['u-emma {"clear":true}', "logout u-emma"]);
    expect(site.days[mockEmma.id]).toEqual([]);
  });
});

describe("who signs in next", () => {
  /** Emma prayed today offline, and logged out: her account has not heard of it. */
  async function emmaLeavesADayBehind() {
    await emmaWithFourDays();
    site.network = "offline";
    completeSession("rem-1");
    await signOut().catch(() => undefined);
    site.network = "up";
    site.asked = [];
  }

  it("Emma again: the day is sent, and her streak is whole", async () => {
    await emmaLeavesADayBehind();
    await in_(mockEmma);
    expect(site.days[mockEmma.id]).toEqual([TODAY, ...before(4)]);
    expect(shown()).toBe(5);
    // Her Prayed marks stayed with her.
    expect(marked("rem-1")).toBe(true);
  });

  it("someone else: none of it reaches his account, her marks are not his, and both wait for her", async () => {
    await emmaLeavesADayBehind();
    site.days[mockMarcus.id] = before(2);
    await in_(mockMarcus);
    // His days are asked for, and nothing is sent.
    expect([...new Set(site.asked)]).toEqual(["days of u-marcus"]);
    expect(site.days[mockMarcus.id]).toEqual(before(2));
    expect(store()).toMatchObject({ owner: "u-marcus", days: before(2), pending: {} });
    expect(shown()).toBe(2);
    expect(marked("rem-1")).toBe(false);
    // Emma comes back: the day she prayed here is sent now, and her marks are hers again.
    await signOut();
    await in_(mockEmma);
    expect(site.days[mockEmma.id]).toEqual([TODAY, ...before(4)]);
    expect(site.days[mockMarcus.id]).toEqual(before(2));
    expect(shown()).toBe(5);
    expect(marked("rem-1")).toBe(true);
    expect(await onShelf(mockEmma.id)).toEqual([]);
  });

  it("an account created here starts with no day and no mark", async () => {
    await emmaLeavesADayBehind();
    await create();
    expect(store()).toMatchObject({ owner: "u-marcus", days: [], pending: {} });
    expect(site.days[mockMarcus.id]).toEqual([]);
    expect(marked("rem-1")).toBe(false);
    completeSession("rem-1");
    await settle();
    expect(site.days[mockMarcus.id]).toEqual([TODAY]);
  });

  it("her session ended by the website (another device): the same", async () => {
    await emmaWithFourDays();
    resetBootForTests();
    await bootAccount();
    await settle();
    site.network = "offline";
    completeSession("rem-1");
    mockEnded();
    await settle();
    expect(useAccount.getState().user).toBeNull();
    expect((await onShelf(mockEmma.id))[0]!.prayerDays!.pending).toHaveProperty(TODAY);
    expect(store()).toMatchObject({ owner: null, days: [] });
    site.network = "up";
    await in_(mockMarcus);
    expect(site.days[mockMarcus.id]).toEqual([]);
    expect(shown()).toBe(0);
    await signOut();
    await in_(mockEmma);
    expect(site.days[mockEmma.id]).toEqual([TODAY, ...before(4)]);
  });
});

describe("a new phone, or the app installed again", () => {
  it("signing in brings the streak, and today's prayer goes on from it", async () => {
    site.days[mockEmma.id] = before(30);
    await in_(mockEmma);
    expect(shown()).toBe(30);
    completeSession("rem-1");
    expect(shown()).toBe(31);
    await settle();
    expect(site.days[mockEmma.id]).toEqual([TODAY, ...before(30)]);
  });

  it("a prayer prayed before the account has answered joins its days", async () => {
    site.days[mockEmma.id] = before(30);
    site.network = "offline";
    await in_(mockEmma);
    completeSession("rem-1");
    await settle();
    expect(shown()).toBe(1);
    site.network = "up";
    await syncPrayerDays();
    expect(shown()).toBe(31);
    expect(site.days[mockEmma.id]).toEqual([TODAY, ...before(30)]);
  });

  it("the next launch, signed in, learns what another phone prayed", async () => {
    await emmaWithFourDays();
    site.days[mockEmma.id] = [TODAY, ...before(4)];
    resetBootForTests();
    await bootAccount();
    await syncPrayerDays();
    expect(shown()).toBe(5);
  });
});

describe("the account deleted", () => {
  const entry = (id: string): InboxEntry => ({
    id,
    kind: "general",
    title: "A moment of prayer",
    url: "/",
    firedAt: new Date(NOON - 3_600_000).toISOString(),
  });

  it("the days, the Prayed marks and the bell's list leave the phone, and nothing more is sent", async () => {
    await emmaWithFourDays();
    completeSession("rem-1");
    useInbox.getState().add(entry("r:a@2026-12-12"));
    site.network = "up";
    await deleteAccount("correct horse");
    await settle();
    expect(site.asked).toEqual(["delete u-emma"]);
    expect(store()).toMatchObject({
      owner: null,
      days: [],
      pending: {},
      clear: null,
      lastZone: null,
      marks: {},
    });
    expect(useCompletions.getState().items).toEqual([]);
    expect(useInbox.getState().entries).toEqual([]);
    // And from what is kept for the next launch.
    const kept = await usePrayerDays.persist.getOptions().storage!.getItem(PRAYER_DAYS_STORAGE_KEY);
    expect(kept!.state).toMatchObject({ owner: null, days: [], pending: {}, marks: {} });
    // The same person, with a new account here, starts anew.
    await create();
    expect(store()).toMatchObject({ owner: "u-marcus", days: [], pending: {} });
  });

  it("the reminders that fired before it are not listed again afterwards", async () => {
    await emmaWithFourDays();
    await checkInbox();
    startInbox();
    useReminders.setState({
      items: [
        {
          id: "rem-1",
          kind: "general",
          enabled: true,
          hour: 13,
          minute: 0,
          repeat: { kind: "daily" },
        } as never,
      ],
    });
    // Her 1 PM reminder has fired, and is still in Notification Center as the account goes.
    jest.setSystemTime(NOON + 2 * 3_600_000);
    const inCenter = {
      date: NOON + 3_600_000,
      request: {
        identifier: "r:rem-1",
        content: { title: "A moment of prayer", data: { kind: "general", url: "/" } },
      },
    };
    let look: Promise<void> = Promise.resolve();
    let listed = -1;
    jest
      .spyOn(Notifications, "getPresentedNotificationsAsync")
      .mockImplementation(async () => [inCenter] as never);
    jest.spyOn(Notifications, "dismissAllNotificationsAsync").mockImplementation(async () => {
      // The bell's list is empty already, before the system takes its own away.
      listed = useInbox.getState().entries.length;
      // The app looks while the notifications are being taken away.
      look = checkInbox();
      await look;
      jest.mocked(Notifications.getPresentedNotificationsAsync).mockResolvedValue([]);
    });
    await deleteAccount("correct horse");
    await look;
    expect(listed).toBe(0);
    expect(useInbox.getState().entries).toEqual([]);
    await checkInbox();
    expect(useInbox.getState().entries).toEqual([]);
  });

  it("refused (a wrong password), everything stays", async () => {
    await emmaWithFourDays();
    completeSession("rem-1");
    useInbox.getState().add(entry("r:a@2026-12-12"));
    await expect(deleteAccount("wrong")).rejects.toBeInstanceOf(ApiError);
    expect(shown()).toBe(5);
    expect(marked("rem-1")).toBe(true);
    expect(useInbox.getState().entries).toHaveLength(1);
  });
});
