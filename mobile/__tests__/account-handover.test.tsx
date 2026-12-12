/**
 * One phone, one account at a time (local account-sync check, 2026-12-05): signing out keeps
 * the account's favorites and parish on the phone, as the app says, but a DIFFERENT account
 * signing in or created here never receives them (they leave the phone; they stay in their
 * own account). An account created on a phone that nobody used starts from the phone's settings
 * instead of its defaults replacing them; after another member, from the language and the look
 * alone. The calendar's Church follows the account both ways, and is sent only when the member
 * chose it here. A sync that answers after its account signed out changes nothing on the phone.
 * What waits for a member's next login, and how, is in shelf.test.ts.
 */
import { act } from "@testing-library/react-native";

import type { AccountApi, ServerFavorite, ServerSettings } from "@/api/account";
import { ApiError } from "@/api/errors";
import { FOLLOWING, useAccount } from "@/store/account";
import { useCompletions } from "@/inbox/completions";
import { useInbox } from "@/inbox/store";
import { useFavorites, type Favorite } from "@/store/favorites";
import { setOwner } from "@/store/phone";
import { useReminders } from "@/store/reminders";
import { DEFAULT_SETTINGS, useSettings, type MyParish } from "@/store/settings";
import {
  resetSync,
  setAccountApi,
  settingsFromServer,
  settingsPatchFor,
  startAccountSync,
  syncFavorites,
  syncSettings,
} from "@/sync/account";

type Call = { op: string; args: unknown[] };

const calls: Call[] = [];
let serverFavorites: Record<string, ServerFavorite[]> = {};
let serverSettings: Record<string, ServerSettings> = {};
let current = "u-x";
let nextUser = { id: "u-y", email: "y@example.org", firstName: "Yolanda", lastName: "Reyes" };
/** Holds GET /me/favorites until released (the sign-out race). */
let holdFavorites: Promise<void> | null = null;
let offline = false;
const reach = () => {
  if (offline) throw new ApiError("offline", 0);
};

const mockApi = {
  agreement: async () => null,
  login: async () => {
    current = nextUser.id;
    return { user: nextUser, agreement: null };
  },
  register: async () => {
    current = nextUser.id;
    serverFavorites[nextUser.id] = [];
    // A new account's answers are the server's defaults.
    serverSettings[nextUser.id] = {
      language: "en",
      prayerLanguage: null,
      theme: "light",
      audioVoice: "female",
      audioRate: 1,
      myParish: null,
      myParishWithdrawn: null,
      church: null,
      country: null,
    };
    return { user: nextUser, tokens: {}, agreement: null };
  },
  logout: async () => {
    calls.push({ op: "logout", args: [] });
  },
  deleteAccount: async () => undefined,
  settings: async () => {
    reach();
    calls.push({ op: "settings", args: [current] });
    return serverSettings[current] ?? null;
  },
  patchSettings: async (p: Record<string, unknown>) => {
    reach();
    calls.push({ op: "patch", args: [current, p] });
    return serverSettings[current] ?? null;
  },
  favorites: async () => {
    reach();
    const who = current;
    calls.push({ op: "favorites", args: [who] });
    if (holdFavorites) await holdFavorites;
    return serverFavorites[who] ?? [];
  },
  putFavorite: async (type: string, slug: string) => {
    reach();
    calls.push({ op: "put", args: [current, `${type}:${slug}`] });
    const list = (serverFavorites[current] ??= []);
    if (!list.some((f) => f.item.slug === slug)) {
      list.push({
        favoriteId: `f-${slug}`,
        savedAt: "2026-12-05T08:00:00Z",
        item: { id: `id-${slug}`, type, slug, title: slug },
      });
    }
    return {};
  },
  deleteFavorite: async (type: string, slug: string) => {
    reach();
    calls.push({ op: "delete", args: [current, `${type}:${slug}`] });
    serverFavorites[current] = (serverFavorites[current] ?? []).filter((f) => f.item.slug !== slug);
    return {};
  },
} as unknown as AccountApi;

jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock("@/api", () => ({
  getAccountApi: () => mockApi,
  getSession: () => ({ signedIn: async () => true, whose: async () => null }),
  setOnSignedOut: () => undefined,
}));

// eslint-disable-next-line import/first
import { deleteAccount, signIn, signOut, signUp } from "@/account";
// eslint-disable-next-line import/first
import { forgetShelf } from "@/account/shelf";

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

const PARISH_X: MyParish = {
  id: "parish-x",
  slug: "assumption-roman-catholic-church-chicago",
  title: "Assumption Roman Catholic Church",
  designationLabel: "Parish",
  place: "Chicago",
  country: "United States",
  url: "https://etviafidei.com/parishes/assumption-roman-catholic-church-chicago",
};
const PARISH_HERE: MyParish = { ...PARISH_X, id: "parish-here", slug: "saint-here" };

const fav = (slug: string): Favorite => ({
  id: `id-${slug}`,
  type: "prayer",
  slug,
  title: slug,
  savedAt: "2026-12-05T07:00:00Z",
});
const srvFav = (slug: string): ServerFavorite => ({
  favoriteId: `f-${slug}`,
  savedAt: "2026-12-05T07:00:00Z",
  item: { id: `id-${slug}`, type: "prayer", slug, title: slug },
});
const slugs = () =>
  useFavorites
    .getState()
    .items.map((f) => f.slug)
    .sort();
const sentTo = (who: string, op: string) =>
  calls.filter((c) => c.op === op && c.args[0] === who).map((c) => c.args[1]);

/** Says whose the things are that stay on this phone when a login ends (src/account/door.ts). */
const theyAre = (id: string | null) =>
  setOwner([useFavorites, useSettings, useReminders, useInbox, useCompletions], id);
/** Whether X's login here is from this version, which says whose those things are. */
let named = true;

/** Account X is signed in on this phone, merged: two favorites and its parish here. */
function signedInAsX() {
  current = "u-x";
  serverFavorites = { "u-x": [srvFav("hail-mary"), srvFav("memorare")] };
  serverSettings = {
    "u-x": {
      language: "en",
      prayerLanguage: null,
      theme: "dark",
      audioVoice: "male",
      audioRate: 1,
      myParish: null,
      myParishWithdrawn: null,
    },
  };
  // The phone's state first (nobody signed in, so nothing is sent), then the account.
  useAccount.setState({ user: null, agreementRequired: false, previous: null });
  resetSync();
  useFavorites.setState({
    items: [fav("hail-mary"), fav("memorare")],
    pending: [],
    synced: ["prayer:hail-mary", "prayer:memorare"],
  });
  useSettings.setState({
    ...DEFAULT_SETTINGS,
    appearance: "dark",
    voice: "male",
    myParish: PARISH_X,
    parishNotice: null,
  });
  useAccount.setState({
    user: { id: "u-x", email: "x@example.org", firstName: "Emma", lastName: "Dawson" } as never,
    syncedUserId: "u-x",
    settingsUserId: "u-x",
  });
  theyAre(named ? "u-x" : null);
}

beforeEach(async () => {
  named = true;
  for (const id of ["u-x", "u-y"]) await forgetShelf(id);
  calls.length = 0;
  holdFavorites = null;
  offline = false;
  resetSync();
  setAccountApi(mockApi);
  nextUser = { id: "u-y", email: "y@example.org", firstName: "Yolanda", lastName: "Reyes" };
});

describe.each([
  ["a login of this version", true],
  ["one from before 1.4, which does not say whose it is", false],
])("signing out, then another account on the same phone: %s", (_name, ofThisVersion) => {
  beforeEach(() => void (named = ofThisVersion));

  it("signing out keeps the account's favorites and parish here, and remembers whose they are", async () => {
    signedInAsX();
    await act(async () => signOut());
    expect(useAccount.getState().user).toBeNull();
    expect(slugs()).toEqual(["hail-mary", "memorare"]);
    expect(useSettings.getState().myParish?.id).toBe("parish-x");
    expect(useAccount.getState().previous).toEqual({
      id: "u-x",
      favorites: ["prayer:hail-mary", "prayer:memorare"],
      parishId: "parish-x",
    });
  });

  it("a different account signing in receives none of them, and they leave the phone", async () => {
    signedInAsX();
    await act(async () => signOut());
    // Saved while signed out, after the sign-out: this phone's, so it goes to who signs in.
    await act(async () => {
      useFavorites
        .getState()
        .toggle({ id: "id-angelus", type: "prayer", slug: "angelus", title: "The Angelus" });
    });
    serverFavorites["u-y"] = [srvFav("our-father")];
    serverSettings["u-y"] = {
      language: "en",
      prayerLanguage: null,
      theme: "light",
      audioVoice: "female",
      audioRate: 1.25,
      myParish: null,
      myParishWithdrawn: null,
    };
    await act(async () => {
      await signIn("y@example.org", "correct horse");
    });
    await wait(100);
    expect(sentTo("u-y", "put")).toEqual(["prayer:angelus"]);
    expect(sentTo("u-y", "patch")).toEqual([]);
    expect(slugs()).toEqual(["angelus", "our-father"]);
    // The account's own parish (none) and settings, not X's.
    expect(useSettings.getState().myParish).toBeNull();
    expect(useSettings.getState()).toMatchObject({
      appearance: "light",
      voice: "female",
      rate: 1.25,
    });
    expect(useAccount.getState().previous).toBeNull();
  });

  const X = { id: "u-x", email: "x@example.org", firstName: "Emma", lastName: "Dawson" };
  const xAgain = async () => {
    nextUser = X;
    await act(async () => {
      await signIn("x@example.org", "correct horse");
    });
    await wait(100);
  };

  it("the same account signing in again goes on where it left off", async () => {
    signedInAsX();
    serverSettings["u-x"] = { ...serverSettings["u-x"], myParish: PARISH_X as never };
    await act(async () => signOut());
    // On the website meanwhile: one removed, one saved. Neither is undone here.
    serverFavorites["u-x"] = [srvFav("hail-mary"), srvFav("angelus")];
    await xAgain();
    expect(slugs()).toEqual(["angelus", "hail-mary"]);
    expect(sentTo("u-x", "put")).toEqual([]);
    expect(useSettings.getState().myParish?.id).toBe("parish-x");
    expect(useAccount.getState().previous).toBeNull();
  });

  it("what she changed here without internet, then Log out: it is sent at her next login", async () => {
    signedInAsX();
    startAccountSync();
    offline = true;
    await act(async () => {
      useFavorites.getState().remove("prayer", "memorare");
      useFavorites
        .getState()
        .toggle({ id: "id-angelus", type: "prayer", slug: "angelus", title: "The Angelus" });
      useSettings.getState().setAppearance("light");
    });
    await act(async () => signOut().catch(() => undefined));
    offline = false;
    calls.length = 0;
    // Another voice chosen on the website meanwhile is not replaced by this phone's.
    serverSettings["u-x"] = { ...serverSettings["u-x"], audioVoice: "female" };
    await xAgain();
    expect(slugs()).toEqual(["angelus", "hail-mary"]);
    expect(sentTo("u-x", "delete")).toEqual(["prayer:memorare"]);
    expect(sentTo("u-x", "put")).toEqual(["prayer:angelus"]);
    expect(sentTo("u-x", "patch")).toEqual([{ theme: "light" }]);
    expect(useSettings.getState().appearance).toBe("light");
    await act(async () => syncSettings());
    expect(useSettings.getState().voice).toBe("female");
  });

  it("none of that is sent to another account, then or later", async () => {
    signedInAsX();
    startAccountSync();
    offline = true;
    await act(async () => {
      useFavorites.getState().remove("prayer", "memorare");
      useSettings.getState().setAppearance("light");
    });
    await act(async () => signOut().catch(() => undefined));
    offline = false;
    calls.length = 0;
    serverFavorites["u-y"] = [srvFav("memorare")];
    serverSettings["u-y"] = { ...serverSettings["u-x"], theme: "dark" };
    await act(async () => {
      await signIn("y@example.org", "correct horse");
    });
    await wait(1000);
    expect(slugs()).toEqual(["memorare"]);
    expect(useSettings.getState().appearance).toBe("dark");
    expect(calls.filter((c) => ["put", "delete", "patch"].includes(c.op))).toEqual([]);
  });

  it("an account created here after another signed out gets none of the other's favorites or parish", async () => {
    signedInAsX();
    await act(async () => signOut());
    await act(async () => {
      await signUp({
        email: "y@example.org",
        password: "Correct-horse-1",
        firstName: "Yolanda",
        lastName: "Reyes",
        registrationToken: "t",
        agreement: null,
        birth: { month: 3, year: 1996, parentConsent: false },
      });
    });
    await wait(100);
    expect(sentTo("u-y", "put")).toEqual([]);
    const patches = sentTo("u-y", "patch") as Record<string, unknown>[];
    expect(patches).toHaveLength(1);
    expect(patches[0]).not.toHaveProperty("myParish");
    expect(slugs()).toEqual([]);
    expect(useSettings.getState().myParish).toBeNull();
    // Of X's settings only what Yolanda had before her eyes: the look, and the language.
    expect(patches[0]).toEqual({ theme: "dark", language: "en" });
    expect(useSettings.getState()).toMatchObject({ appearance: "dark", voice: "female" });
  });

  it("deleting the account leaves nothing to keep apart from the next one", async () => {
    signedInAsX();
    await act(async () => deleteAccount("correct horse"));
    expect(useAccount.getState().previous).toBeNull();
    expect(slugs()).toEqual([]);
  });

  it("a sync that answers after its account signed out changes nothing here", async () => {
    signedInAsX();
    let release: () => void = () => undefined;
    holdFavorites = new Promise<void>((r) => (release = r));
    serverFavorites["u-x"] = [srvFav("hail-mary"), srvFav("memorare"), srvFav("glory-be")];
    let run: Promise<void> = Promise.resolve();
    await act(async () => {
      run = syncFavorites();
    });
    await act(async () => signOut());
    // Now a different account signs in; then X's late answer arrives.
    serverFavorites["u-y"] = [];
    serverSettings["u-y"] = { language: "en", theme: "light", myParish: null };
    holdFavorites = null;
    await act(async () => {
      await signIn("y@example.org", "correct horse");
    });
    await act(async () => {
      release();
      await run;
    });
    await wait(100);
    expect(slugs()).toEqual([]);
    expect(sentTo("u-y", "put")).toEqual([]);
  });
});

describe("an account created on a phone that nobody used starts from the phone", () => {
  beforeEach(() => theyAre(null));

  it("its look, voice, speed, prayer language, parish and chosen Church are saved to it", async () => {
    useAccount.setState({ user: null, syncedUserId: null, previous: null });
    useFavorites.setState({ items: [fav("hail-mary")], pending: [], synced: [] });
    useSettings.setState({
      ...DEFAULT_SETTINGS,
      appearance: "dark",
      voice: "male",
      rate: 1.5,
      prayerLanguage: "la",
      church: "maronite",
      myParish: PARISH_HERE,
    });
    nextUser = { id: "u-new", email: "new@example.org", firstName: "Emma", lastName: "Dawson" };
    await act(async () => {
      await signUp({
        email: "new@example.org",
        password: "Correct-horse-1",
        firstName: "Emma",
        lastName: "Dawson",
        registrationToken: "t",
        agreement: null,
        birth: { month: 3, year: 1996, parentConsent: false },
      });
    });
    await wait(100);
    const patches = sentTo("u-new", "patch") as Record<string, unknown>[];
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({
      theme: "dark",
      audioVoice: "male",
      audioRate: 1.5,
      prayerLanguage: "la",
      church: "maronite",
      myParish: { id: "parish-here" },
    });
    // The new account's defaults never replaced the phone's choices.
    expect(useSettings.getState()).toMatchObject({
      appearance: "dark",
      voice: "male",
      rate: 1.5,
      church: "maronite",
    });
    expect(sentTo("u-new", "put")).toEqual(["prayer:hail-mary"]);
  });

  it("the default Church is not sent unasked", async () => {
    useAccount.setState({ user: null, syncedUserId: null, previous: null });
    useFavorites.setState({ items: [], pending: [], synced: [] });
    useSettings.setState({ ...DEFAULT_SETTINGS });
    nextUser = { id: "u-new2", email: "new2@example.org", firstName: "Emma", lastName: "Dawson" };
    await act(async () => {
      await signUp({
        email: "new2@example.org",
        password: "Correct-horse-1",
        firstName: "Emma",
        lastName: "Dawson",
        registrationToken: "t",
        agreement: null,
        birth: { month: 3, year: 1996, parentConsent: false },
      });
    });
    await wait(100);
    const patches = sentTo("u-new2", "patch") as Record<string, unknown>[];
    expect(patches).toHaveLength(1);
    expect(patches[0]).not.toHaveProperty("church");
    expect(patches[0]).not.toHaveProperty("myParish");
  });
});

describe("the calendar's Church follows the account", () => {
  it("the account's Church is taken; none chosen there leaves the phone's", () => {
    expect(settingsFromServer({ church: "byzantine" }, ["en-US"]).church).toBe("byzantine");
    expect(settingsFromServer({ church: null }, ["en-US"])).not.toHaveProperty("church");
    expect(settingsFromServer({ church: "atlantis" }, ["en-US"])).not.toHaveProperty("church");
  });

  it("sent only when the member chose it here", () => {
    const s = {
      locale: null,
      prayerLanguage: null,
      appearance: "light" as const,
      voice: "female" as const,
      rate: 1 as const,
      myParish: null,
      church: "coptic" as const,
    };
    const changed = { settings: FOLLOWING, parish: false, church: false, notice: null };
    expect(settingsPatchFor(s, ["en-US"], changed)).not.toHaveProperty("church");
    expect(settingsPatchFor(s, ["en-US"], { ...changed, church: true }).church).toBe("coptic");
  });

  it("signed in: the account's Church is applied; one chosen here is sent once", async () => {
    signedInAsX();
    startAccountSync(); // already running from the sign-ins above; a no-op then
    serverSettings["u-x"] = { ...serverSettings["u-x"], church: "melkite" };
    await act(async () => syncSettings());
    expect(useSettings.getState().church).toBe("melkite");
    expect(sentTo("u-x", "patch")).toEqual([]);
    await act(async () => useSettings.getState().setChurch("ukrainian"));
    await wait(900);
    const patches = sentTo("u-x", "patch") as Record<string, unknown>[];
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({ church: "ukrainian" });
    // A later change of another setting does not echo the Church.
    await act(async () => useSettings.getState().setAppearance("light"));
    await wait(900);
    const after = sentTo("u-x", "patch") as Record<string, unknown>[];
    expect(after).toHaveLength(2);
    expect(after[1]).not.toHaveProperty("church");
  });
});
