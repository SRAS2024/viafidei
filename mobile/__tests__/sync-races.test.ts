/**
 * The sync (src/sync/account.ts) when things cross: a setting changed while the account is asked
 * or told, or without internet and the app closed; a member who leaves while their changes are on
 * the way, and the next one who signs in before the answers have come. Every answer of the small
 * server here is given by the test, when it wants.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act } from "@testing-library/react-native";

import type { AccountApi, ServerSettings, SettingsPatch } from "@/api/account";
import { ApiError } from "@/api/errors";
import { ACCOUNT_STORAGE_KEY, useAccount } from "@/store/account";
import { forgetFavorites, useFavorites } from "@/store/favorites";
import { forgetSavedReadings, useSavedReadings } from "@/store/savedReadings";
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  useSettings,
  type MyParish,
} from "@/store/settings";
import {
  adoptPhoneSettings,
  resetSync,
  setAccountApi,
  startAccountSync,
  syncFavorites,
  syncSavedReadings,
  syncSettings,
} from "@/sync/account";

const member = (name: string) => ({
  id: `u-${name}`,
  email: `${name}@example.com`,
  firstName: name,
  lastName: "Test",
  emailVerified: true,
});
const EMMA = member("emma");
const MARCUS = member("marcus");

/** Every call, in the name of who was signed in as it went out, until the test answers it. */
type Call = {
  who: string;
  what: string;
  answer: (value?: unknown) => void;
  refuse: (e: ApiError) => void;
};
let calls: Call[];
let settingsOf: Record<string, ServerSettings>;
const ask = (what: string) =>
  new Promise<never>((resolve, reject) => {
    calls.push({
      who: useAccount.getState().user?.firstName ?? "nobody",
      what,
      answer: (value) => resolve((value ?? null) as never),
      refuse: reject,
    });
  });
/** Every settings PATCH, as it was sent. */
let patches: SettingsPatch[] = [];
const server = {
  settings: () => ask("settings?"),
  patchSettings: (p: SettingsPatch) => {
    patches.push(p);
    return ask(
      ["settings", p.theme, "myParish" in p ? `parish ${p.myParish?.id}` : ""]
        .filter(Boolean)
        .join(" "),
    );
  },
  favorites: () => ask("favorites?"),
  putFavorite: (_t: string, slug: string) => ask(`favorite ${slug}`),
  deleteFavorite: (_t: string, slug: string) => ask(`no favorite ${slug}`),
  savedReadings: () => ask("readings?"),
  putSavedReading: (r: { date: string }) => ask(`reading ${r.date}`),
  deleteSavedReading: (r: { date: string }) => ask(`no reading ${r.date}`),
  prayerDays: async () => [],
  changePrayerDays: async () => [],
} as unknown as AccountApi;

const OFFLINE = new ApiError("offline", 0);
const HELD = new ApiError("forbidden", 403, { reason: "agreement_required" });
const pass = (ms = 0) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
/** The calls still open, said shortly. */
const open = () => calls.map((c) => `${c.who}: ${c.what}`);
/** Answers the oldest open call (a list: empty; the settings: what the account has). */
const answer = async (value?: unknown) => {
  const call = calls.shift()!;
  const id = `u-${call.who}`;
  call.answer(
    value ?? (call.what === "settings?" ? settingsOf[id] : call.what.endsWith("?") ? [] : null),
  );
  await pass();
};
const refuse = async (e: ApiError) => {
  calls.shift()!.refuse(e);
  await pass();
};

const parish = (id: string): MyParish => ({
  id,
  slug: id,
  title: id,
  designationLabel: "Parish",
  place: "Chicago",
  country: "United States",
  url: `https://etviafidei.com/parishes/${id}`,
});
const favorite = (slug: string) => ({ id: slug, type: "prayer" as const, slug, title: slug });
const reading = (date: string) => ({
  ...{ date, church: "roman" as const, mass: null, variant: null },
  title: date,
});
const of = (over: Partial<ServerSettings> = {}): ServerSettings => ({
  ...{ language: "en", prayerLanguage: null, theme: "light", audioVoice: "female", audioRate: 1 },
  ...{ myParish: null, myParishWithdrawn: null },
  ...(over as object),
});

let stop: () => void;
beforeEach(async () => {
  jest.useFakeTimers();
  calls = [];
  settingsOf = { "u-emma": of(), "u-marcus": of() };
  useSettings.setState({ ...DEFAULT_SETTINGS });
  forgetFavorites();
  forgetSavedReadings();
  setAccountApi(server);
  stop = () => undefined;
  // Emma has been signed in here before: her settings and favorites were merged then.
  resetSync();
  useAccount.setState({
    ...{ user: EMMA, agreementRequired: false },
    ...{ syncedUserId: EMMA.id, settingsUserId: EMMA.id },
  });
});
afterEach(async () => {
  stop();
  // Whatever is still open ends, so that no run is left for the next test.
  while (calls.length) await refuse(OFFLINE);
  jest.useRealTimers();
});
/** The sync as the app starts it, its first questions answered. */
async function started() {
  stop = startAccountSync();
  await pass();
  while (calls.length) await answer();
}
const leave = () => {
  useAccount.getState().clear();
  forgetFavorites();
  forgetSavedReadings();
  resetSync();
};

describe("a setting changed here", () => {
  it("without internet, with the app closed after: it goes at the next launch, and stays", async () => {
    await started();
    await act(async () => useSettings.getState().setAppearance("dark"));
    await pass(1000);
    expect(open()).toEqual(["emma: settings dark"]);
    await refuse(OFFLINE);
    // Closed: what is left is what was kept on the phone.
    stop();
    const kept = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
    useAccount.setState({
      unsent: { settings: [], parish: false, church: false, notice: null },
    });
    await act(async () => {
      await AsyncStorage.setItem(ACCOUNT_STORAGE_KEY, kept!);
      await useAccount.persist.rehydrate();
    });
    stop = startAccountSync();
    await pass();
    // Sent first: what the account still has never replaces it.
    expect(open()).toEqual(["emma: settings dark"]);
    await answer();
    settingsOf["u-emma"] = of({ theme: "dark" });
    while (calls.length) await answer();
    expect(useSettings.getState().appearance).toBe("dark");
    await act(async () => void syncSettings());
    expect(open()).toEqual(["emma: settings?"]);
  });

  it("while the account is asked: the answer does not undo it, and it goes out", async () => {
    await started();
    void syncSettings();
    await pass();
    expect(open()).toEqual(["emma: settings?"]);
    await act(async () => useSettings.getState().setAppearance("dark"));
    settingsOf["u-emma"] = of({ theme: "light", audioVoice: "male" });
    await answer();
    // The rest of the answer is taken.
    expect(useSettings.getState()).toMatchObject({ appearance: "dark", voice: "male" });
    expect(open()).toEqual(["emma: settings dark"]);
    await answer();
    await pass(1000);
    expect(open()).toEqual([]);
  });

  it("while the one before it is on its way: the last one is what the account gets", async () => {
    await started();
    await act(async () => useSettings.getState().setMyParish(parish("saint-ann")));
    await pass(1000);
    expect(open()).toEqual(["emma: settings parish saint-ann"]);
    await act(async () => useSettings.getState().setMyParish(parish("saint-paul")));
    await pass(1000);
    await answer();
    expect(open()).toEqual(["emma: settings parish saint-paul"]);
    await answer();
    expect(useAccount.getState().unsent).toEqual({
      ...{ settings: [], parish: false, church: false },
      notice: null,
    });
    expect(useSettings.getState().myParish?.id).toBe("saint-paul");
  });

  it("right after signing in, before everything is merged: it is not taken back", async () => {
    useAccount.setState({ syncedUserId: null, settingsUserId: null });
    settingsOf["u-emma"] = of({ theme: "light", audioVoice: "male" });
    stop = startAccountSync();
    await pass();
    await answer();
    expect(useSettings.getState().voice).toBe("male");
    // The favorites are still on their way.
    expect(open()).toEqual(["emma: favorites?"]);
    await act(async () => useSettings.getState().setAppearance("dark"));
    await pass(1000);
    expect(open()).toEqual(["emma: favorites?", "emma: settings dark"]);
    expect(useSettings.getState().appearance).toBe("dark");
  });

  it("right after signing in, while the settings cannot be read: it goes alone, the rest is taken", async () => {
    useAccount.setState({ syncedUserId: null, settingsUserId: null });
    settingsOf["u-emma"] = of({ theme: "light", audioVoice: "male", audioRate: 1.5 });
    stop = startAccountSync();
    await pass();
    await refuse(new ApiError("server_error", 500));
    // The favorites could be read: the first sync has ended.
    while (calls.length) await answer();
    expect(useAccount.getState()).toMatchObject({ syncedUserId: EMMA.id, settingsUserId: null });
    await act(async () => useSettings.getState().setAppearance("dark"));
    await pass(1000);
    expect(open()).toEqual(["emma: settings?"]);
    await answer();
    expect(useSettings.getState()).toMatchObject({ appearance: "dark", voice: "male", rate: 1.5 });
    expect(open()).toEqual(["emma: settings dark"]);
    expect(patches.at(-1)).toEqual({ theme: "dark" });
  });

  it("only what the member changed is sent, not what another device may have changed since", async () => {
    await started();
    await act(async () => {
      useSettings.getState().setVoice("male");
      useSettings.getState().setRate(1.25);
    });
    await pass(1000);
    expect(patches.at(-1)).toEqual({ audioVoice: "male", audioRate: 1.25 });
  });

  it("the phone's own language, changed under 'Same as device': the account learns it", async () => {
    // The phone speaks English now; it spoke French when this account was last looked at.
    settingsOf["u-emma"] = { ...of(), language: "fr" };
    useAccount.setState({ phoneLanguage: "fr" });
    patches = [];
    await started();
    expect(patches).toEqual([{ language: "en" }]);
    expect(useSettings.getState().locale).toBeNull();
    expect(useAccount.getState().phoneLanguage).toBe("en");
    // Said once; and a language chosen in the app is never touched by the phone's.
    patches = [];
    await act(async () => useSettings.setState({ locale: "de" }));
    await pass(1000);
    while (calls.length) await answer();
    patches = [];
    useAccount.setState({ phoneLanguage: "fr" });
    settingsOf["u-emma"] = { ...of(), language: "de" };
    await act(async () => void syncSettings());
    while (calls.length) await answer();
    expect(patches).toEqual([]);
    expect(useSettings.getState().locale).toBe("de");
  });

  it("the first look after the update only notes what the phone speaks", async () => {
    settingsOf["u-emma"] = { ...of(), language: "fr" };
    useAccount.setState({ phoneLanguage: null });
    patches = [];
    await started();
    expect(patches).toEqual([]);
    expect(useSettings.getState().locale).toBe("fr");
    expect(useAccount.getState().phoneLanguage).toBe("en");
  });

  it("what the phone kept, read later than the sync began, is not a change of the member's", async () => {
    await started();
    const kept = { state: { ...DEFAULT_SETTINGS, voice: "male" }, version: 1 };
    await act(async () => {
      await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(kept));
      await useSettings.persist.rehydrate();
    });
    expect(useSettings.getState().voice).toBe("male");
    await pass(1000);
    expect(open()).toEqual([]);
  });

  it("a new account starts from the phone's settings, also when they could not go at once", async () => {
    useSettings.setState({ appearance: "dark" });
    useAccount.setState({ user: MARCUS, syncedUserId: null, settingsUserId: null });
    adoptPhoneSettings(MARCUS.id);
    stop = startAccountSync();
    await pass();
    expect(open()).toEqual(["marcus: settings dark"]);
    await refuse(OFFLINE);
    while (calls.length) await answer();
    void syncSettings();
    await pass();
    expect(open()).toEqual(["marcus: settings dark"]);
  });
});

describe("the last member's changes are on their way as the next one signs in", () => {
  it("the rest of them never goes to the next member's account", async () => {
    await started();
    await act(async () => {
      for (const slug of ["one", "two"]) useFavorites.getState().toggle(favorite(slug));
      for (const day of ["2026-12-12", "2026-12-13"]) {
        useSavedReadings.getState().save(reading(day), EMMA.id);
      }
    });
    await pass(400);
    expect(open().sort()).toEqual(["emma: favorite one", "emma: reading 2026-12-12"]);
    leave();
    useAccount.setState({ user: MARCUS, syncedUserId: MARCUS.id, settingsUserId: MARCUS.id });
    await answer();
    await answer();
    expect(open()).toEqual([]);
    expect(useFavorites.getState().items).toEqual([]);
    expect(useSavedReadings.getState().items).toEqual([]);
  });

  it("his own sync follows hers as soon as it has ended", async () => {
    await started();
    void syncSettings();
    void syncFavorites();
    void syncSavedReadings();
    await pass();
    expect(open()).toEqual(["emma: settings?", "emma: favorites?", "emma: readings?"]);
    leave();
    useAccount.setState({ user: MARCUS, syncedUserId: MARCUS.id, settingsUserId: MARCUS.id });
    settingsOf["u-marcus"] = of({ theme: "dark" });
    const his = Promise.all([syncSettings(), syncFavorites(), syncSavedReadings()]);
    await pass();
    for (let i = 0; i < 3; i++) await answer();
    expect(open()).toEqual(["marcus: settings?", "marcus: favorites?", "marcus: readings?"]);
    while (calls.length) await answer();
    await act(async () => void (await his));
    expect(useSettings.getState().appearance).toBe("dark");
  });

  it("that the Terms & Conditions waited for her says nothing about him", async () => {
    await started();
    await act(async () => {
      useSettings.getState().setAppearance("dark");
      useFavorites.getState().toggle(favorite("one"));
      useSavedReadings.getState().save(reading("2026-12-12"), EMMA.id);
    });
    await pass(1000);
    expect(open()).toHaveLength(3);
    leave();
    useAccount.setState({ user: MARCUS, syncedUserId: MARCUS.id, settingsUserId: MARCUS.id });
    while (calls.length) await refuse(HELD);
    expect(useAccount.getState().agreementRequired).toBe(false);
  });
});

describe("favorites changed while the favorites are on their way", () => {
  const here = () => useFavorites.getState().items.map((f) => f.slug);
  const has = (...slugs: string[]) =>
    slugs.map((slug) => ({ item: favorite(slug), savedAt: "2026-12-12T08:00:00.000Z" }));

  it("one removed while the account is asked does not come back", async () => {
    await started();
    void syncFavorites();
    await pass();
    await answer(has("one", "two"));
    expect(here()).toEqual(["one", "two"]);
    void syncFavorites();
    await pass();
    await act(async () => useFavorites.getState().remove("prayer", "two"));
    await answer(has("one", "two"));
    expect(here()).toEqual(["one"]);
    await pass(400);
    expect(open()).toEqual(["emma: no favorite two"]);
    await answer();
    await answer(has("one"));
    expect(useFavorites.getState()).toMatchObject({ pending: [], synced: ["prayer:one"] });
  });

  it("one changed while another is on its way, and fails, still waits", async () => {
    await started();
    void syncFavorites();
    await pass();
    await answer(has("one"));
    await act(async () => useFavorites.getState().toggle(favorite("two")));
    await pass(400);
    expect(open()).toEqual(["emma: favorite two"]);
    await act(async () => useFavorites.getState().remove("prayer", "one"));
    await refuse(OFFLINE);
    expect(useFavorites.getState().pending.map((op) => `${op.op} ${op.slug}`)).toEqual([
      "put two",
      "delete one",
    ]);
  });

  it("one saved while this phone's own are sent for the first time stays too", async () => {
    useAccount.setState({ user: null, syncedUserId: null });
    useFavorites.getState().toggle(favorite("one"));
    useFavorites.getState().toggle(favorite("two"));
    useAccount.setState({ user: MARCUS });
    void syncFavorites();
    await pass();
    await answer(has("three"));
    expect(open()).toEqual(["marcus: favorite two"]);
    await act(async () => useFavorites.getState().toggle(favorite("four")));
    await answer();
    await answer();
    expect(here().sort()).toEqual(["four", "one", "three", "two"]);
    expect(useFavorites.getState().pending.map((op) => op.slug)).toEqual(["four"]);
  });

  it("one saved goes as soon as they have come, and is waited for", async () => {
    await started();
    void syncFavorites();
    await pass();
    await act(async () => useFavorites.getState().toggle(favorite("one")));
    await pass(400);
    expect(open()).toEqual(["emma: favorites?"]);
    const ended = jest.fn();
    void syncFavorites().then(ended);
    await answer();
    expect(open()).toEqual(["emma: favorite one"]);
    expect(ended).not.toHaveBeenCalled();
    await answer();
    await answer(has("one"));
    expect(ended).toHaveBeenCalled();
    expect(useFavorites.getState()).toMatchObject({ pending: [], items: [{ slug: "one" }] });
  });

  it("what fails is not sent over and over", async () => {
    await started();
    await act(async () => useFavorites.getState().toggle(favorite("one")));
    await pass(400);
    void syncFavorites();
    await refuse(OFFLINE);
    // Asked again meanwhile: once more, and then it waits.
    expect(open()).toEqual(["emma: favorite one"]);
    await refuse(OFFLINE);
    await pass(5000);
    expect(open()).toEqual([]);
    expect(useFavorites.getState().pending).toHaveLength(1);
  });
});
