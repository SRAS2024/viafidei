/**
 * The Rosary's page calls today's mysteries those of the day it is where the phone is, by the days
 * each set carries, whatever day the page was had from the website on: without the internet, open
 * over midnight, after a flight. What is marked as today's, what is on show and what Pray along
 * prays agree; only under the hand of whoever is praying them do yesterday's, or others that were
 * chosen, stay on show.
 *
 * The whole app is drawn, against a website that answers as the real one does.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";

import { MemoryCache } from "@/api/cache";
import { ApiClient } from "@/api/client";
import { getPlayer, usePlayer, type Snapshot } from "@/audio";
import { SUPPORTED_LOCALES, translatorFor } from "@/i18n";
import { rosarySetName } from "@/i18n/content";
import { downloadItem } from "@/offline/downloads";
import { signedInForTests } from "@/onboarding/gate";
import { ROSARY_PATH } from "@/reminders/model";
import { useSettings } from "@/store/settings";
import { APP, comeBack, listen, press, said, settle } from "./support/app";
import { phoneHome, phoneIn } from "./support/zone";

const SLUG = "how-to-pray-the-rosary";
const SETS = [
  ["joyful", "Joyful Mysteries", "Monday & Saturday", "The Annunciation"],
  ["sorrowful", "Sorrowful Mysteries", "Tuesday & Friday", "The Agony in the Garden"],
  ["glorious", "Glorious Mysteries", "Sunday & Wednesday", "The Resurrection"],
  ["luminous", "Luminous Mysteries", "Thursday", "The Baptism in the Jordan"],
] as const;
type Key = (typeof SETS)[number][0];
/** Sunday first. */
const WEEK: Key[] = [
  "glorious",
  "joyful",
  "sorrowful",
  "glorious",
  "luminous",
  "sorrowful",
  "joyful",
];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The guide as the website words it on a weekday. */
const guideOn = (weekday: number) => ({
  id: "g1",
  type: "guide",
  slug: SLUG,
  title: "How to Pray the Rosary",
  url: `https://etviafidei.com${ROSARY_PATH}`,
  language: { requested: "en" },
  prayAlong: { kind: "guide", slug: SLUG, set: WEEK[weekday] },
  body: {
    outline: [{ id: "guide-mysteries", title: "The Mysteries" }],
    sections: [],
    prayers: [],
    rosary: {
      todaySet: WEEK[weekday],
      sets: SETS.map(([key, name, days, first]) => ({
        key,
        name,
        days,
        mysteries: [{ number: 1, name: first }],
        prayAlong: { kind: "guide", slug: SLUG, set: key },
      })),
    },
  },
});
const web = { offline: false };
/** The website's own clock is UTC: the weekday asked for, else the day it is there. */
const answer = (url: URL): unknown => {
  const weekday = Number(url.searchParams.get("weekday") ?? new Date().getUTCDay());
  const path = url.pathname.replace("/api/v1", "");
  if (path === `/items/guide/${SLUG}`) return guideOn(weekday);
  if (path === `/items/guide/${SLUG}/offline`) return { item: guideOn(weekday), audio: [] };
  if (path === "/pray-along") {
    const clip = { type: "clip", url: "https://etviafidei.com/api/pray-along/clip/a", ready: true };
    return { title: "The Rosary", album: null, lang: "en", total: 1, ready: 1, items: [clip] };
  }
  return null;
};
const copies = new MemoryCache();
const mockClient = new ApiClient({
  baseUrl: () => "https://etviafidei.com/api/v1",
  locale: () => useSettings.getState().locale ?? "en",
  cache: copies,
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url) => {
    if (web.offline) throw new TypeError("Network request failed");
    const body = answer(new URL(url));
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 });
  },
});
jest.mock("@/api/index", () => ({
  getApiClient: () => mockClient,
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
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
/** Noon in New York on that weekday of the week of Sunday, December 13, 2026. */
const noonOn = (weekday: number) => Date.parse("2026-12-13T17:00:00.000Z") + weekday * 24 * HOUR;
const MONDAY = 1;
const TEN_TO_MIDNIGHT = noonOn(MONDAY) + 12 * HOUR - 10 * MINUTE;

beforeEach(async () => {
  jest.useFakeTimers({ now: noonOn(MONDAY) });
  phoneIn("America/New_York");
  web.offline = false;
  await copies.clear();
  listen();
  await act(async () => {
    useSettings.setState({ locale: "en", onboarded: true, myParish: null } as never);
    signedInForTests();
    getPlayer().stop();
    usePlayer.setState({ key: null, state: "idle" });
  });
});
afterEach(() => {
  phoneHome();
  jest.restoreAllMocks();
});

async function open(): Promise<void> {
  await renderRouter(APP, { initialUrl: "/" });
  await settle();
  await act(async () => router.push(ROSARY_PATH as never));
  await settle();
}
/** The sets' chips: what is one choice among a few, whether it is told as checked or as selected. */
const chips = () =>
  screen.getAllByRole(/^(radio|button)$/).flatMap(({ props }) => {
    const state = { ...props.accessibilityState };
    const on =
      props["aria-checked"] ?? state.checked ?? props["aria-selected"] ?? state.selected ?? null;
    return on === null ? [] : [{ name: props.accessibilityLabel as string, on: Boolean(on) }];
  });
/** The sets marked as today's, the one on show (its first mystery too), and Pray along's. */
function rosary() {
  const keyOf = (name: string) => SETS.find(([, set]) => name.includes(set))?.[0];
  const first = SETS.find(([, , , mystery]) => screen.queryByText(mystery));
  const prays = screen.getByTestId("pray-along-main").props.accessibilityLabel as string;
  return {
    marked: chips()
      .filter((c) => /today/i.test(c.name))
      .map((c) => keyOf(c.name)),
    chosen: chips()
      .filter((c) => c.on)
      .map((c) => keyOf(c.name)),
    shown: first?.[0],
    prays: keyOf(prays),
  };
}
const all = (key: Key) => ({ marked: [key], chosen: [key], shown: key, prays: key });
/** `key` is on show, and prayed, on a day whose own are `today`. */
const shown = (key: Key, today: Key) => ({ ...all(key), marked: [today] });
const choose = (name: string) =>
  fireEvent.press(screen.getByRole(/^(radio|button)$/, { name: new RegExp(`^${name}`) }));
/** What the player is at, as the engine says it. */
const playerIs = (state: Partial<Snapshot>) =>
  act(async () => (getPlayer() as unknown as { set: (s: Partial<Snapshot>) => void }).set(state));

describe("without the internet", () => {
  it.each(DAYS.map((day, i) => [day, WEEK[i]!, i] as const))(
    "downloaded on a Monday and opened on a %s, they are the %s mysteries",
    async (_day, key, weekday) => {
      await downloadItem({ type: "guide", slug: SLUG, title: "The Rosary" });
      web.offline = true;
      jest.setSystemTime(noonOn(weekday));
      await open();
      expect(rosary()).toEqual(all(key));
      await press("pray-along-main");
      expect(usePlayer.getState().key).toBe(`guide|${SLUG}||${key}|`);
    },
  );

  it("a page opened on one day is there on the next", async () => {
    await open();
    expect(rosary()).toEqual(all("joyful"));
    web.offline = true;
    jest.setSystemTime(noonOn(MONDAY + 1));
    await act(async () => router.back());
    await settle();
    await act(async () => router.push(ROSARY_PATH as never));
    await settle();
    expect(rosary()).toEqual(all("sorrowful"));
  });
});

describe("while the page is open", () => {
  it("the mark moves at midnight; what is being read stays until three, then is the day's", async () => {
    jest.setSystemTime(TEN_TO_MIDNIGHT);
    await open();
    await settle(9 * MINUTE);
    expect(rosary()).toEqual(all("joyful"));
    await settle(MINUTE + SECOND);
    expect(rosary()).toEqual(shown("joyful", "sorrowful"));
    // Opened after midnight, the page is the new day's at once.
    await act(async () => router.back());
    await settle();
    await act(async () => router.push(ROSARY_PATH as never));
    await settle();
    expect(rosary()).toEqual(all("sorrowful"));
  });

  it("left open in the evening, it is the new day's in the morning", async () => {
    jest.setSystemTime(TEN_TO_MIDNIGHT);
    await open();
    jest.setSystemTime(noonOn(MONDAY) + 14.5 * HOUR);
    await comeBack();
    expect(rosary()).toEqual(shown("joyful", "sorrowful"));
    await settle(31 * MINUTE);
    expect(rosary()).toEqual(all("sorrowful"));
  });

  it("after a flight it goes by the day where the phone is now", async () => {
    jest.setSystemTime(noonOn(MONDAY) + 8 * HOUR); // 8 PM in New York
    await open();
    expect(rosary()).toEqual(all("joyful"));
    phoneIn("Asia/Tokyo"); // Tuesday, 10 AM
    await settle(MINUTE);
    expect(rosary()).toEqual(all("sorrowful"));
    phoneIn("America/New_York");
    await comeBack();
    expect(rosary()).toEqual(all("joyful"));
  });

  it("mysteries chosen by hand stay on show that day; another day opens on its own", async () => {
    await open();
    await choose("Luminous");
    expect(rosary()).toEqual(shown("luminous", "joyful"));
    jest.setSystemTime(noonOn(MONDAY) + 2 * HOUR);
    await comeBack();
    expect(rosary()).toEqual(shown("luminous", "joyful"));
    jest.setSystemTime(noonOn(MONDAY + 1));
    await comeBack();
    expect(rosary()).toEqual(all("sorrowful"));
  });
});

describe("while the Rosary is prayed", () => {
  it("over midnight the mysteries being prayed stay, to their end; the mark moves", async () => {
    jest.setSystemTime(TEN_TO_MIDNIGHT);
    await open();
    await press("pray-along-main");
    await settle();
    expect(usePlayer.getState()).toMatchObject({ key: `guide|${SLUG}||joyful|`, state: "playing" });
    await settle(20 * MINUTE);
    expect(rosary()).toEqual(shown("joyful", "sorrowful"));
    // Prayed on past three in the morning, they stay as well.
    await playerIs({ state: "playing", key: `guide|${SLUG}||joyful|` });
    jest.setSystemTime(noonOn(MONDAY) + 15 * HOUR);
    await settle(2 * MINUTE);
    await playerIs({ state: "finished" });
    await settle();
    // Its end is said, and nothing moved under the hand.
    expect(said().at(-1)).toBe("Finished.");
    expect(rosary()).toEqual(shown("joyful", "sorrowful"));
    // Come back to, the page is on the day's own again.
    await comeBack();
    expect(rosary()).toEqual(all("sorrowful"));
  });

  it("the page opened meanwhile shows the mysteries that are being prayed", async () => {
    await open();
    await choose("Luminous");
    await press("pray-along-main");
    await settle();
    await act(async () => router.back());
    await settle();
    await act(async () => router.push(ROSARY_PATH as never));
    await settle();
    expect(rosary()).toEqual(shown("luminous", "joyful"));
    expect(screen.getByTestId("pray-along-main").props.accessibilityLabel).toMatch(/^Pause/);
  });
});

it("in every language the day's own set is the one marked", async () => {
  jest.setSystemTime(noonOn(MONDAY + 3));
  for (const locale of SUPPORTED_LOCALES) {
    const t = translatorFor(locale);
    await act(async () => useSettings.setState({ locale }));
    await open();
    const label = rosarySetName(t, { key: "luminous", name: "Luminous Mysteries" });
    const marked = t("site:rosary.todayChip", { label });
    expect(chips().filter((c) => c.on)).toEqual([{ name: marked, on: true }]);
    await act(async () => screen.unmount());
  }
});
