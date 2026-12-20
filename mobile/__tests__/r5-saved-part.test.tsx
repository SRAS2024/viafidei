/**
 * Round 5, lane offline (verify r4-offline r3, new problem 1): offline, Explore's main page drew
 * "You're offline, and this hasn't been saved on this device yet." under its bar while it showed
 * its six featured prayers, from the prayer library this phone keeps. Only the day was not saved,
 * and the day is one part of the page. A page that shows saved content uses the saved copies'
 * words ("You're offline. Showing saved copies."), drawn and said, once; the day's own notice
 * stays drawn in its place, with Try again, and is not said as a second offline sentence.
 *
 * And (its nit 2): the words a part gives the page leave with the part. A list that got no answer
 * and then came after Try again shows its rows: offline, its line is the app's own, drawn and
 * said.
 *
 * The whole app, on iOS (VoiceOver) and Android (TalkBack).
 */
import { router } from "expo-router";
import { act, renderRouter, screen, within } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { translate } from "@/i18n";
import { OFFLINE_AFTER_MS } from "@/offline/network";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";
import { listen, press, quiet, said, settle } from "./support/app";
import { internet } from "./support/network";
import { routesOn } from "./support/routes";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
type MockOpts = { query?: Record<string, string | number | null | undefined> };
/** The prayer library (and the pages of its prayers) is kept on this phone. */
let mockLibrary = true;
/** Via Fidei answers for the saints' list (after Try again, in the G test). */
let mockAnswering = false;
/**
 * Via Fidei does not answer: what this phone keeps is shown in its place. The day ("/today") is
 * never kept here: a new day, without the reading reminder.
 */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  const language = { requested: "en", shown: "en", machineTranslated: false, pending: 0 };
  const items = Array.from({ length: 8 }, (_, i) => ({
    ...{ id: `p${i + 1}`, type: "prayer", slug: `saved-prayer-${i + 1}` },
    ...{ title: `Saved Prayer ${i + 1}`, subtitle: null, meta: ["General"], translated: true },
  }));
  const LIBRARY = { items, page: { number: 1, size: 100, total: items.length, count: 1 } };
  const saint = (n: number) => ({
    ...{ id: `s${n}`, type: "saint", slug: `saint-${n}`, title: `Saint Number ${n}` },
    ...{ subtitle: null, meta: [], translated: true },
  });
  const SAINTS = { items: [saint(1), saint(2)], page: { number: 1, size: 30, total: 2, count: 1 } };
  const prayer = (slug: string, title: string) => ({
    ...{ id: slug, type: "prayer", slug, title, subtitle: null, related: [], language },
    url: `https://etviafidei.com/prayers/${slug}`,
    body: {
      prayer: {
        ...{ slug, title, url: "", shown: "en" },
        variants: [
          { code: "en", label: "English", lang: "en", status: "received", text: `${title} text.` },
        ],
      },
    },
  });
  const copyOf = (path: string) => {
    if (!mockLibrary) return null;
    if (path === "/sections/prayers/items") return LIBRARY;
    const m = path.match(/^\/items\/prayer\/(saved-prayer-(\d+))$/);
    return m ? prayer(m[1]!, `Saved Prayer ${m[2]}`) : null;
  };
  return {
    getApiClient: () => ({
      cached: async (path: string) => copyOf(path),
      get: async (path: string, _opts?: MockOpts) => {
        if (mockAnswering && path === "/sections/saints/items") {
          return { data: SAINTS, source: "network", stale: false };
        }
        const copy = copyOf(path);
        if (copy) {
          return { data: copy, source: "cache", stale: true, why: new ApiError("offline", 0) };
        }
        throw new ApiError("offline", 0);
      },
      store: async () => undefined,
      keep: async () => undefined,
      copies: async () => [],
      cacheKey: (p: string) => p,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(90_000);

const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const LINE = en("offline.line");
const NOTHING = en("offline.nothingSaved");
const NO_ANSWER = en("noAnswer.nothingSaved");
const BACK = en("offline.backOnline");
const was = Platform.OS;
const hidden = { includeHiddenElements: true };

describe.each(["ios", "android"] as const)(
  "a page that shows saved copies, on %s (round 5)",
  (os) => {
    beforeEach(async () => {
      mockLibrary = true;
      mockAnswering = false;
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
      jest.useFakeTimers();
      listen();
      jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation((text) =>
          AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true }),
        );
      await act(async () => {
        useSettings.setState({ locale: "en", onboarded: true, myParish: null } as never);
        signedInForTests();
      });
    });
    afterEach(async () => {
      await internet(true);
      await settle(5000);
      Object.defineProperty(Platform, "OS", { value: was, configurable: true });
      jest.restoreAllMocks();
    });

    /** The line drawn under the bar of the page `testID` (the last of them: the one in front). */
    const lineOf = (testID: string) => {
      const page = screen.queryAllByTestId(testID, hidden).at(-1);
      const line = page ? within(page).queryByTestId("offline-line", hidden) : null;
      return line ? (line.props.accessibilityLabel as string) : null;
    };
    /** Whether the screen reader reads the line on the page `testID` (it is not hidden from it). */
    const lineRead = (testID: string) => {
      const page = screen.queryAllByTestId(testID, hidden).at(-1)!;
      const line = within(page).getByTestId("offline-line", hidden);
      return line.props.accessible === true && line.props.accessibilityElementsHidden !== true;
    };
    const featured = () => screen.queryAllByTestId(/^home-featured-saved-prayer-/, hidden).length;
    /** The day's notice on Explore: its words, and whether Try again is there. */
    const day = () => {
      const page = screen.getByTestId("screen-explore", hidden);
      const notice = within(page).queryByTestId("load-problem", hidden);
      return notice
        ? {
            words: within(notice).queryAllByText(/./, hidden)[0]?.props.children as string,
            tryAgain: within(notice).queryAllByTestId("load-retry", hidden).length,
          }
        : null;
    };
    /** The notices of what could not be had, on the page `testID` in front. */
    const problemsOn = (testID: string) => {
      const page = screen.queryAllByTestId(testID, hidden).at(-1);
      return page ? within(page).queryAllByTestId("load-problem", hidden) : [];
    };
    /** Each time `words` was said (TalkBack may hear two in one). */
    const times = (words: string) => said().filter((s) => s.includes(words)).length;

    it("Explore, online with Via Fidei silent, then offline (H1): the line says saved copies, once", async () => {
      await internet(true);
      await renderRouter(routesOn(os), { initialUrl: "/" });
      await settle(3000);
      expect(featured()).toBeGreaterThan(0);
      expect(day()).toEqual({ words: NO_ANSWER, tryAgain: 1 });
      expect(said()).toEqual([NO_ANSWER]);
      quiet();
      await internet(false);
      await settle(OFFLINE_AFTER_MS + 3000);
      expect(lineOf("screen-explore")).toBe(LINE);
      expect(said()).toEqual([LINE]);
      // The day's notice stays in its place, in the offline words, with Try again; not said.
      expect(day()).toEqual({ words: NOTHING, tryAgain: 1 });
      await settle(8000);
      expect(times(NOTHING)).toBe(0);
      // Back online: once, and the day's words change back where they stand.
      await internet(true);
      await settle(OFFLINE_AFTER_MS + 2000);
      expect(said()).toEqual([LINE, BACK]);
      expect(day()).toEqual({ words: NO_ANSWER, tryAgain: 1 });
    });

    it("Explore opened offline (H2): the line says saved copies, once; the day's notice is drawn, not said", async () => {
      await internet(false);
      await renderRouter(routesOn(os), { initialUrl: "/" });
      await settle(OFFLINE_AFTER_MS + 3000);
      expect(featured()).toBeGreaterThan(0);
      expect(lineOf("screen-explore")).toBe(LINE);
      // Its own words: read where it stands, under the bar.
      expect(lineRead("screen-explore")).toBe(true);
      expect(day()).toEqual({ words: NOTHING, tryAgain: 1 });
      await settle(8000);
      expect(said()).toEqual([LINE]);
      // A featured prayer opens from this phone's copy.
      await act(async () => router.push("/prayers/saved-prayer-1" as never));
      await settle(3000);
      expect(screen.getByText("Saved Prayer 1 text.")).toBeTruthy();
      expect(said()).toEqual([LINE]);
      // Back online: said once; the day is not said either.
      await internet(true);
      await act(async () => router.back());
      await settle(OFFLINE_AFTER_MS + 3000);
      expect(said()).toEqual([LINE, BACK]);
    });

    it("Explore with no prayer library kept, opened offline: nothing saved there, in the day's words, once (guard)", async () => {
      mockLibrary = false;
      await internet(false);
      await renderRouter(routesOn(os), { initialUrl: "/" });
      await settle(OFFLINE_AFTER_MS + 3000);
      expect(featured()).toBe(0);
      expect(lineOf("screen-explore")).toBe(NOTHING);
      // One offline sentence on the page for the screen reader too (verify r4-offline r3, nit 3):
      // the day's notice reads it, with Try again; the line, drawn in the same words, is not read.
      expect(lineRead("screen-explore")).toBe(false);
      expect(day()).toEqual({ words: NOTHING, tryAgain: 1 });
      await settle(8000);
      expect(times(NOTHING)).toBe(1);
      expect(times(LINE)).toBe(0);
    });

    it("a list that came after Try again, then offline (G1): its line is the app's own, drawn and said once", async () => {
      await internet(true);
      await renderRouter(routesOn(os), { initialUrl: "/explore/saints" });
      await settle(3000);
      expect(problemsOn("screen-section-saints")).toHaveLength(1);
      mockAnswering = true;
      // The member's own press (it ends what was being said, as on a phone).
      await press("load-retry");
      await settle(3000);
      expect(problemsOn("screen-section-saints")).toHaveLength(0);
      expect(screen.queryAllByText(/Saint Number/, hidden).length).toBeGreaterThan(0);
      mockAnswering = false;
      quiet();
      await internet(false);
      await settle(OFFLINE_AFTER_MS + 3000);
      expect(lineOf("screen-section-saints")).toBe(LINE);
      expect(said()).toEqual([LINE]);
    });
  },
);
