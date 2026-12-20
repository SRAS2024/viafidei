/**
 * Round 5, lane offline (iPhone round-2 F1, the iOS twin of Pixel F2): with the phone online and
 * Via Fidei silent, about 47 s later My Parish and the item pages said "You're offline". The
 * client turns every request that gets no answer (its 15 s quiet limit, three tries) into
 * ApiError("offline", 0), and that is no answer, not a phone without the internet. While the phone
 * is online, no page may draw or say the connection's words, however long the website stays
 * silent: here past every timeout and retry, more than three minutes of the phone's time, on the
 * real client (only `fetch` is the website, and it never answers). A real offline (the system's
 * network) still says offline, once.
 *
 * The whole app, on iOS (VoiceOver) and Android (TalkBack).
 */
import { act, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { getApiClient } from "@/api";
import { OFFLINE_AFTER_MS } from "@/offline/network";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings, type MyParish } from "@/store/settings";
import { listen, quiet, said, settle } from "./support/app";
import { internet } from "./support/network";
import { routesOn } from "./support/routes";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("expo-sqlite", () => jest.requireActual("./support/sqlite").expoSqlite);
const mockKeychain = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (k: string) => mockKeychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockKeychain.set(k, v),
  deleteItemAsync: async (k: string) => void mockKeychain.delete(k),
}));

jest.setTimeout(240_000);

/** The connection's words, in what is drawn (text, names, hints) or said. */
const CONNECTION = /offline|internet|connection|connect to|online again|back online|network/i;
/** The offline feature's own name, which says nothing about the phone now. */
const FEATURE = /download(s|ed)? for offline|available offline|offline copies you downloaded/i;
const bad = (s: string) => CONNECTION.test(s) && !FEATURE.test(s);
/** Longer than every quiet limit and every try again of the client and of the pages. */
const SILENT_MS = 200_000;
const STEP_MS = 5000;

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
function strings(n: Node | Node[] | string | null, out: Set<string>): Set<string> {
  if (!n) return out;
  if (typeof n === "string") return (out.add(n), out);
  if (Array.isArray(n)) return (n.forEach((c) => strings(c, out)), out);
  for (const k of ["accessibilityLabel", "accessibilityHint", "aria-label"]) {
    const v = n.props?.[k];
    if (typeof v === "string" && v) out.add(v);
  }
  (n.children ?? []).forEach((c) => strings(c as Node, out));
  return out;
}
const drawn = () => strings(screen.toJSON() as never, new Set());

/** A parish whose details this phone never kept (Holy Name Cathedral on the iPhone). */
const PARISH: MyParish = {
  id: "cmparishhn",
  slug: "holy-name-cathedral",
  title: "Holy Name Cathedral",
  designationLabel: "Cathedral",
  place: "Chicago, Illinois",
  country: "United States",
  url: "https://etviafidei.com/parishes/holy-name-cathedral",
};
const language = { requested: "en", shown: "en", machineTranslated: false, pending: 0 };
/** A prayer this phone keeps a copy of (Anima Christi on the iPhone: a kept page). */
const KEPT = {
  ...{ id: "p-anima", type: "prayer", slug: "anima-christi", title: "Anima Christi" },
  ...{ subtitle: null, url: "https://etviafidei.com/prayers/anima-christi" },
  ...{ body: { text: "Soul of Christ, sanctify me." }, related: [], language },
};

/** The pages of the round-4 sweep, and My Parish, a kept item page, Saved › Sacraments, Profile. */
const PAGES: [name: string, url: string][] = [
  ["Explore", "/"],
  ["Prayers", "/prayers"],
  ["Saints", "/saints"],
  ["a saint never opened", "/saints/zz-never-saved"],
  ["a prayer never opened", "/prayers/zz-never-saved"],
  ["a prayer kept on this phone", "/prayers/anima-christi"],
  ["Favorites", "/favorites"],
  ["Profile", "/profile"],
  ["Profile settings", "/profile/settings"],
  ["Journals", "/saved/journals"],
  ["Goals", "/profile/goals"],
  ["Milestones", "/profile/milestones"],
  ["Saved › Sacraments", "/saved/sacraments"],
  ["My Parish, its details never kept", "/parish"],
  ["Downloads", "/downloads"],
  ["Devotions", "/explore/devotions"],
];

const was = Platform.OS;
const real = globalThis.fetch;
const asked: string[] = [];

describe.each(["ios", "android"] as const)("online, Via Fidei silent, on %s (round 5)", (os) => {
  beforeEach(async () => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    jest.useFakeTimers();
    listen();
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation((text) =>
        AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true }),
      );
    asked.length = 0;
    // The website: every request is taken and never answered (only the phone gives up on it).
    // A request called off ends as fetch ends it.
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      asked.push(String(url));
      return new Promise((_, reject) =>
        init?.signal?.addEventListener?.("abort", () => reject(new Error("Aborted"))),
      );
    }) as never;
    // A login that holds for the whole test: no renewal is needed to ask.
    const year = new Date(Date.now() + 365 * 86_400_000).toISOString();
    mockKeychain.set(
      "vf.tokens",
      JSON.stringify({
        ...{ accessToken: "a", accessTokenExpiresAt: year, refreshToken: "r" },
        ...{ refreshTokenExpiresAt: year, userId: "test-member" },
      }),
    );
    await act(async () => {
      useSettings.setState({
        ...{ locale: "en", onboarded: true, myParish: PARISH },
        // The device builds' own website (the test environment's), asked at once.
        apiBaseOverride: "http://localhost:3000/api/v1",
      } as never);
      signedInForTests();
      await getApiClient().store("/items/prayer/anima-christi", {}, KEPT);
    });
  });
  afterEach(async () => {
    await internet(true);
    await settle(3000);
    globalThis.fetch = real;
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  it.each(PAGES)(
    "%s: no connection words, drawn or said, in more than three minutes",
    async (_, url) => {
      await internet(true);
      await renderRouter(routesOn(os), { initialUrl: url });
      const seen = new Set<string>();
      for (let left = SILENT_MS; left > 0; left -= STEP_MS) {
        await settle(STEP_MS);
        for (const s of drawn()) if (bad(s)) seen.add(s);
      }
      // The website was asked, and asked again, and never answered.
      expect(asked.length).toBeGreaterThan(1);
      expect({ drawn: [...seen], said: said().filter(bad) }).toEqual({ drawn: [], said: [] });

      // A real offline still says so: once, in the offline words.
      quiet();
      await internet(false);
      await settle(OFFLINE_AFTER_MS + 4000);
      const off = [...drawn()].filter(bad);
      const heard = said().filter(bad);
      expect(off.length + heard.length).toBeGreaterThan(0);
      expect(heard.filter((s) => /offline/i.test(s)).length).toBeLessThanOrEqual(1);
    },
  );
});
