/**
 * The days of the saved readings are on this phone for good (src/mycontent/savedDays.ts): each
 * opens without internet however long ago it was saved, in another time zone, and also when it
 * was saved on another device; and it goes when the reading is no longer saved.
 *
 * The whole app is drawn, and the real client answers over a website made here, with the cache in
 * the phone's own database.
 */
import { router } from "expo-router";
import { act, renderRouter, screen, within } from "expo-router/testing-library";

import type { ReadingRef } from "@/api/account";
import { SqliteCache } from "@/api/cache";
import { ApiClient } from "@/api/client";
import type { Locale } from "@/i18n";
import { keepSavedDays, savedDayCopy, savedMassCopy } from "@/mycontent/savedDays";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetSavedReadings, useSavedReadings, type SavedReading } from "@/store/savedReadings";
import { useSettings } from "@/store/settings";
import { answer, APP, listen, openAt, press, settle } from "./support/app";
import { internet } from "./support/network";
import { phoneHome, phoneIn } from "./support/zone";

jest.mock(
  "expo-network",
  () => jest.requireActual<typeof import("./support/network")>("./support/network").expoNetwork,
);
jest.mock(
  "expo-sqlite",
  () => jest.requireActual<typeof import("./support/sqlite")>("./support/sqlite").expoSqlite,
);
/** Whether the phone has answered for the list (src/store/phone.ts). */
let mockAnswered = true;
jest.mock("@/store/phone", () => ({
  ...jest.requireActual<typeof import("@/store/phone")>("@/store/phone"),
  answered: () => mockAnswered,
}));
const mockClient: { now: ApiClient | null } = { now: null };
jest.mock("@/api/index", () => ({
  getApiClient: () => mockClient.now!,
  getAccountApi: () => ({
    agreement: async () => null,
    agreementCheck: async () => ({ doc: null, state: "unknown" }),
    savedAgreement: async () => null,
    me: async () => null,
  }),
  getSession: () => ({ signedIn: async () => false }),
  setOnSignedOut: () => undefined,
  accountErrorKey: () => "site:auth.error.generic",
}));

jest.setTimeout(60_000);

const DAY_MS = 86_400_000;
const NOW = new Date("2026-12-12T15:00:00Z");
/**
 * Round 4: the website does not answer (`online` false) while the phone's own network is there,
 * so Via Fidei is not answering: never "You're offline" then.
 */
const SHOWN_SAVED = "Via Fidei isn't answering right now. Showing what was saved on this device.";
const NOT_SAVED =
  "Via Fidei isn't answering right now, and this hasn't been saved on this device yet.";

/** What the website was asked for, in order. */
let asked: { path: string; q: Record<string, string> }[];
let online: boolean;
/** What the website answers instead, for the dates named, and when to ask again (s). */
let failing: Record<string, number>;
let retryAfter: number;

const readings = (date: string, title: string) => ({
  date,
  title,
  lectionaryNumber: "8",
  hasText: true,
  masses: [
    { variant: "vigil", label: "Vigil Mass", isActive: false, url: `https://x/?mass=vigil` },
    { variant: null, label: "Mass during the Day", isActive: true, url: `https://x/?mass=day` },
  ],
  sections: [
    {
      kind: "GOSPEL",
      label: "Gospel",
      citation: "Mt 11:2-11",
      body: `Read at ${title}`,
      layout: { form: "prose", paragraphs: [`Read at ${title}`] },
    },
  ],
});
const calendar = { church: "roman", available: true, id: "roman-us", name: "Roman Calendar" };
const dayOf = (date: string) => ({
  date,
  calendar,
  day: {
    date,
    celebration: `The day ${date}`,
    color: "green",
    season: "ordinary",
    seasonLabel: "Ordinary Time",
    lang: "en",
  },
  readings: readings(date, `the day ${date}`),
  saints: [],
  prayerOfTheDay: null,
});

const body = (path: string, q: Record<string, string>): unknown => {
  switch (path) {
    case "/today":
      return dayOf(q.date!);
    case "/readings":
      return { date: q.date, calendar, readings: readings(q.date!, `the ${q.mass} ${q.date}`) };
    default:
      return { items: [], page: { number: 1, size: 30, total: 0, count: 1 } };
  }
};

const base = "https://etviafidei.com/api/v1";
beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  [asked, online, failing, retryAfter, mockAnswered] = [[], true, {}, 300, true];
  mockClient.now = new ApiClient({
    baseUrl: () => base,
    locale: () => useSettings.getState().locale ?? "en",
    cache: new SqliteCache(),
    random: () => 0,
    fetch: async (url) => {
      if (!online) throw new TypeError("Network request failed");
      const [path = "", query] = url.replace(base, "").split("?");
      const q = Object.fromEntries(new URLSearchParams(query));
      asked.push({ path, q });
      const status = failing[q.date ?? ""] ?? 200;
      const headers = { "Content-Type": "application/json", "Retry-After": `${retryAfter}` };
      return new Response(
        JSON.stringify(status === 200 ? body(path, q) : { error: { code: "x" } }),
        { status, headers },
      );
    },
  });
  listen();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: "en", church: "roman", myParish: null });
    signedInForTests();
    forgetSavedReadings();
  });
  // (Drawing the app starts the test's clock anew: nothing may be waiting for it then.)
  await settle(5000);
});
afterEach(async () => {
  await act(async () => {
    forgetSavedReadings();
    useAccount.setState({ user: null, previous: null });
  });
  await settle(5000);
  phoneHome();
  jest.restoreAllMocks();
});

const ref = (date: string, mass: "vigil" | null = null): ReadingRef => ({
  ...{ date, church: "roman", mass, variant: null },
});
const saved = (r: ReadingRef): SavedReading => ({
  ...r,
  title: `Saved ${r.date}`,
  savedAt: NOW.toISOString(),
});
/** The account's list comes to this phone, as after each sync. */
const accountHas = (...list: ReadingRef[]) =>
  act(async () => useSavedReadings.getState().replaceAll("test-member", list.map(saved), []));
/** The days and Masses asked for, as "path date mass". */
const days = () =>
  asked
    .filter((a) => a.path === "/today" || a.path === "/readings")
    .map(({ path, q }) => [path, q.date, q.mass].filter(Boolean).join(" "));
const copies = async () =>
  (await mockClient.now!.copies("/saved-readings/")).map((key) => key.split("?")[0]!).sort();

/** Opens a saved reading from Saved › Saved Readings, as a member does. */
async function openFromSaved(testID: string) {
  await act(async () => router.navigate("/saved/readings"));
  await settle();
  await press(`${testID}-open`);
  await settle(5000);
}
const open = async () => {
  await renderRouter(APP, { initialUrl: "/" });
  await settle(5000);
  asked = [];
};

describe("a saved reading opens without internet", () => {
  it("a year later, with hundreds of other pages read since", async () => {
    await openAt("/calendar?date=2026-12-13");
    await press("save-readings");
    await settle(5000);
    jest.setSystemTime(NOW.getTime() + 365 * DAY_MS);
    const client = mockClient.now!;
    for (let page = 0; page < 320; page++) {
      await client.get("/sections/saints/items", { query: { page } });
    }
    jest.setSystemTime(NOW.getTime() + 375 * DAY_MS);
    await client.get("/sections/saints/items", { query: { page: 0 } });
    const own = { date: "2026-12-13", church: "roman", tz: asked.find((a) => a.q.tz)!.q.tz };
    // The calendar's own answer is long gone.
    expect(await client.cached("/today", { query: own })).toBeNull();

    online = false;
    await act(async () => router.navigate("/"));
    await openFromSaved("saved-reading-2026-12-13-roman");
    expect(screen.getByTestId("celebration")).toHaveTextContent("The day 2026-12-13");
    expect(screen.getByText("Read at the day 2026-12-13")).toBeTruthy();
    expect(screen.getByText(SHOWN_SAVED)).toBeTruthy();
    expect(screen.getByTestId("save-readings").props.accessibilityLabel).toBe("Saved");
  });

  it("in another time zone than it was saved in", async () => {
    phoneIn("America/Denver");
    await openAt("/calendar?date=2026-12-13");
    await press("save-readings");
    await settle(5000);
    phoneIn("Europe/Rome");
    online = false;
    await openFromSaved("saved-reading-2026-12-13-roman");
    expect(screen.getByText("Read at the day 2026-12-13")).toBeTruthy();
    expect(screen.getByText(SHOWN_SAVED)).toBeTruthy();
  });

  it("when it was saved on another device, and for the Mass it was saved for", async () => {
    phoneIn("Europe/Warsaw");
    await open();
    await accountHas(ref("2026-12-24", "vigil"), ref("2026-12-13"));
    await settle(5000);
    expect(days()).toEqual([
      "/today 2026-12-24",
      "/readings 2026-12-24 vigil",
      "/today 2026-12-13",
    ]);
    // In the country's calendar of where the phone is.
    expect(new Set(asked.map((a) => a.q.tz))).toEqual(new Set(["Europe/Warsaw"]));
    online = false;
    await openFromSaved("saved-reading-2026-12-24-roman-vigil");
    expect(screen.getByTestId("celebration")).toHaveTextContent("The day 2026-12-24");
    expect(screen.getByText("Read at the vigil 2026-12-24")).toBeTruthy();
    expect(screen.queryByText("Read at the day 2026-12-24")).toBeNull();
  });

  it("also in the language chosen since", async () => {
    await open();
    await accountHas(ref("2026-12-13"));
    await settle(5000);
    const speak = (locale: Locale) => act(async () => useSettings.setState({ locale }));
    await speak("es");
    await settle(5000);
    expect(asked.filter((a) => a.path === "/today" && a.q.date === "2026-12-13")).toEqual([
      expect.objectContaining({ q: expect.objectContaining({ lang: "en" }) as unknown }),
      expect.objectContaining({ q: expect.objectContaining({ lang: "es" }) as unknown }),
    ]);
    online = false;
    await openFromSaved("saved-reading-2026-12-13-roman");
    expect(screen.getByText("Read at the day 2026-12-13")).toBeTruthy();
  });

  it("with what the website said of it last", async () => {
    await open();
    await accountHas(ref("2026-12-13"));
    await settle(5000);
    const client = mockClient.now!;
    await client.store(savedDayCopy(ref("2026-12-13")), { keep: true }, { date: "an older text" });
    await openFromSaved("saved-reading-2026-12-13-roman");
    expect(await client.cached(savedDayCopy(ref("2026-12-13")))).toEqual(dayOf("2026-12-13"));
  });

  it("whole, also when the calendar only has the day from the reminder's week", async () => {
    phoneIn("Europe/Rome");
    await open();
    await accountHas(ref("2026-12-13"));
    await settle(5000);
    const client = mockClient.now!;
    const { saints, prayerOfTheDay, ...fromTheWeek } = dayOf("2026-12-13");
    const own = { date: "2026-12-13", tz: "Europe/Rome", church: "roman" };
    await client.store("/today", { query: own }, fromTheWeek);
    online = false;
    await openFromSaved("saved-reading-2026-12-13-roman");
    expect(screen.getByText("Read at the day 2026-12-13")).toBeTruthy();
    const name = savedDayCopy(ref("2026-12-13"));
    expect(await client.cached(name)).toMatchObject({ saints, prayerOfTheDay });
    // Where there is nothing else, the week's is kept.
    await client.forget(client.cacheKey(name));
    await act(async () => router.back());
    await openFromSaved("saved-reading-2026-12-13-roman");
    expect(await client.cached(name)).toEqual(fromTheWeek);
  });

  it("and one whose day has not come yet says that it is not here", async () => {
    await open();
    online = false;
    await accountHas(ref("2026-12-13"));
    await settle(5000);
    await openFromSaved("saved-reading-2026-12-13-roman");
    expect(screen.getByText(NOT_SAVED)).toBeTruthy();
    expect(screen.queryByTestId("celebration")).toBeNull();
  });
});

it("the readings of a Mass are asked for in the phone's time zone, as their day is", async () => {
  phoneIn("Europe/Warsaw");
  await openAt("/calendar?date=2027-01-06&mass=vigil");
  const mass = asked.find((a) => a.path === "/readings")!;
  expect(mass.q).toEqual({
    ...{ date: "2027-01-06", mass: "vigil", church: "roman", lang: "en" },
    tz: "Europe/Warsaw",
  });
});

describe("a reading that is no longer saved loses its copies", () => {
  const VIGIL = ref("2026-12-24", "vigil");
  const DAY = ref("2026-12-24");
  const OTHER = ref("2026-12-13");
  beforeEach(async () => {
    await open();
    await accountHas(VIGIL, DAY, OTHER);
    await settle(5000);
    expect(await copies()).toEqual(
      [savedDayCopy(OTHER), savedDayCopy(DAY), savedMassCopy(VIGIL)].sort(),
    );
  });

  it("removed here, beside the readings", async () => {
    await openAt("/calendar?date=2026-12-13");
    await press("save-readings");
    await answer("Remove");
    await settle(5000);
    expect(await copies()).toEqual([savedDayCopy(DAY), savedMassCopy(VIGIL)]);
  });

  it("the day stays while another of its Masses is saved", async () => {
    await act(async () => useSavedReadings.getState().remove(DAY));
    await settle(5000);
    expect(await copies()).toEqual([savedDayCopy(OTHER), savedDayCopy(DAY), savedMassCopy(VIGIL)]);
    await act(async () => useSavedReadings.getState().remove(VIGIL));
    await settle(5000);
    expect(await copies()).toEqual([savedDayCopy(OTHER)]);
  });

  it("removed on another device", async () => {
    await accountHas(VIGIL);
    await settle(5000);
    expect(await copies()).toEqual([savedDayCopy(VIGIL), savedMassCopy(VIGIL)]);
  });

  it("logged out, the account deleted, or another member", async () => {
    await act(async () => forgetSavedReadings());
    await settle(5000);
    expect(await copies()).toEqual([]);
  });

  it("in every language it was kept in", async () => {
    await act(async () => useSettings.setState({ locale: "es" }));
    await settle(5000);
    expect(await copies()).toHaveLength(6);
    await accountHas(OTHER);
    await settle(5000);
    expect(await copies()).toEqual([savedDayCopy(OTHER), savedDayCopy(OTHER)]);
  });

  it("but a list this phone could not read yet is not an empty one", async () => {
    mockAnswered = false;
    await act(async () => forgetSavedReadings());
    await settle(5000);
    expect(await copies()).toHaveLength(3);
    mockAnswered = true;
    await act(async () => void keepSavedDays());
    await settle(5000);
    expect(await copies()).toEqual([]);
  });
});

describe("what is missing is asked for", () => {
  // Days of each test's own: those without an answer are remembered while the app runs.
  let month = 0;
  const on = (day: number) => `2027-${String(month).padStart(2, "0")}-${day}`;
  const list = (n: number) => Array.from({ length: n }, (_, i) => ref(on(10 + i)));
  beforeEach(async () => {
    month += 1;
    await open();
  });

  it("one after another, and nothing once it is here", async () => {
    await accountHas(...list(4));
    await settle(1100);
    expect(days()).toHaveLength(1);
    await settle(5000);
    expect(days()).toHaveLength(4);
    await accountHas(...list(4));
    await settle(5000);
    expect(days()).toHaveLength(4);
  });

  it("not without internet, and as soon as it is back", async () => {
    online = false;
    await accountHas(...list(3));
    await settle(20_000);
    expect(days()).toEqual([]);
    online = true;
    await internet(true);
    await settle(5000);
    expect(days()).toHaveLength(3);
    expect(await copies()).toHaveLength(3);
    // Nothing is missing any more: a change of the signal asks for nothing.
    await internet(false);
    await internet(true);
    await settle(5000);
    expect(days()).toHaveLength(3);
  });

  it("a day the website has no answer for holds up none of the others, and comes last then", async () => {
    failing = { [on(10)]: 404, [on(12)]: 500 };
    await accountHas(...list(4));
    await settle(30_000);
    expect(await copies()).toEqual([savedDayCopy(list(4)[1]!), savedDayCopy(list(4)[3]!)]);
    failing = {};
    asked = [];
    await accountHas(...list(4), ref(on(20)));
    await settle(30_000);
    expect(days()).toEqual([on(20), on(10), on(12)].map((date) => `/today ${date}`));
    expect(await copies()).toHaveLength(5);
  });

  it("a website that answers nothing is left alone until the next time", async () => {
    failing = Object.fromEntries(list(9).map((r) => [r.date, 500]));
    await accountHas(...list(9));
    await settle(120_000);
    expect(new Set(days()).size).toBe(3);
  });

  it("too many requests: the rest the next time", async () => {
    failing = { [on(11)]: 429 };
    await accountHas(...list(4));
    await settle(300_000);
    expect(days()).toEqual([`/today ${on(10)}`, `/today ${on(11)}`]);
    failing = {};
    await accountHas(...list(4));
    await settle(30_000);
    expect(await copies()).toHaveLength(4);
  });

  it("too many requests for a moment: the rest comes by itself", async () => {
    [failing, retryAfter] = [{ [on(11)]: 429 }, 60];
    await accountHas(...list(4));
    await settle(50_000);
    expect(days()).toEqual([`/today ${on(10)}`, `/today ${on(11)}`]);
    failing = {};
    await settle(30_000);
    expect(await copies()).toHaveLength(4);
    await settle(300_000);
    expect(days()).toHaveLength(5);
  });

  it("one taken out of the list while it is asked for is not kept", async () => {
    const client = mockClient.now!;
    const get = client.get.bind(client);
    jest.spyOn(client, "get").mockImplementation(async (path, opts) => {
      const found = await get(path, opts);
      if (opts?.query?.date === on(10)) useSavedReadings.getState().remove(list(1)[0]!);
      return found as never;
    });
    await accountHas(...list(2));
    await settle(10_000);
    expect(await copies()).toEqual([savedDayCopy(list(2)[1]!)]);
  });

  it("a phone that takes nothing more is asked with one reading at a time", async () => {
    const store = jest.spyOn(mockClient.now!, "store").mockResolvedValue(false);
    await accountHas(...list(4));
    await settle(30_000);
    expect(days()).toHaveLength(1);
    store.mockRestore();
    await accountHas(...list(4));
    await settle(30_000);
    expect(await copies()).toHaveLength(4);
  });
});

it("taken out while its day is being kept: the copy goes again", async () => {
  await openAt("/calendar?date=2026-12-13");
  const client = mockClient.now!;
  const store = client.store.bind(client);
  jest.spyOn(client, "store").mockImplementation(async (name, ...rest) => {
    if (name.startsWith("/saved")) {
      await new Promise((r) => setTimeout(r, 3000));
    }
    return store(name, ...rest);
  });
  await press("save-readings");
  await settle(500);
  await act(async () => useSavedReadings.getState().remove(ref("2026-12-13")));
  await settle(10_000);
  expect(await copies()).toEqual([]);
  expect(within(screen.getByTestId("screen-calendar")).getByTestId("celebration")).toBeTruthy();
});
