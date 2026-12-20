/**
 * Round 4, lane offline (Pixel F2): with the phone online and Via Fidei not answering, the prayer's
 * page said "You're offline. Showing what was saved on this device." The offline words are for a
 * phone that is offline (src/offline/network.ts) and for nothing else: Via Fidei not answering is
 * its own state, in its own true words. What is said is said where something was said before,
 * once, and never over a prayer; a change of the network alone changes the words where they stand
 * and is not said for that (the app's one line says the phone has gone offline, once).
 *
 * And (round 4, NIT): a line held over a prayer, when it is finally said, uses the words of the
 * page then in front: on the Terms & Conditions with no copy kept, "You're offline. Connect to the
 * internet and try again.", as that page draws its line, never "Showing saved copies".
 *
 * The whole app, on iOS (VoiceOver) and Android (TalkBack).
 */
import { router } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { usePlayer } from "@/audio";
import { translate } from "@/i18n";
import { OFFLINE_AFTER_MS } from "@/offline/network";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";
import { listen, quiet, said, settle } from "./support/app";
import { internet } from "./support/network";
import { routesOn } from "./support/routes";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
type MockOpts = { query?: Record<string, string | number | null | undefined> };
/**
 * Via Fidei does not answer (each question ends with no answer, the client's "offline"): what this
 * phone has saved is shown in its place, the prayer and today; the Terms & Conditions are not kept.
 */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  const language = { requested: "en", shown: "en", machineTranslated: false, pending: 0 };
  const COPIES: Record<string, object> = {
    "/items/prayer/our-father": {
      ...{ id: "p1", type: "prayer", slug: "our-father", title: "Our Father" },
      ...{ subtitle: null, url: "https://etviafidei.com/prayers/our-father" },
      ...{ body: { text: "Our Father, who art in heaven." }, related: [], language },
    },
  };
  const today = ({ query = {} }: MockOpts) => ({
    date: query.date,
    calendar: { church: query.church, available: true, id: null, name: null },
    ...{ day: null, readings: null, saints: [], prayerOfTheDay: null },
  });
  const copyOf = (path: string, opts: MockOpts = {}) =>
    path === "/today" ? today(opts) : (COPIES[path] ?? null);
  return {
    getApiClient: () => ({
      cached: async (path: string, opts?: MockOpts) => copyOf(path, opts),
      get: async (path: string, opts?: MockOpts) => {
        const copy = copyOf(path, opts);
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
      // No copy of the Agreement on this phone, and no answer.
      savedAgreement: async () => null,
      agreementCheck: async () => ({
        doc: null,
        state: "unknown",
        error: new ApiError("offline", 0),
      }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(90_000);

const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const LINE = "You're offline. Showing saved copies.";
const CONNECT = "You're offline. Connect to the internet and try again.";
const BACK = "You're back online.";
const NO_ANSWER_SAVED =
  "Via Fidei isn't answering right now. Showing what was saved on this device.";
const OFFLINE_SAVED = "You're offline. Showing what was saved on this device.";
const NO_ANSWER_NOTHING =
  "Via Fidei isn't answering right now, and this hasn't been saved on this device yet.";
/** Anything that says the phone is offline, or that it is back: none of it while it is online. */
const OFFLINE_WORDS = /offline|back online|needs the internet/i;
const was = Platform.OS;

describe.each(["ios", "android"] as const)("Via Fidei not answering, on %s (round 4)", (os) => {
  beforeEach(async () => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    jest.useFakeTimers();
    listen();
    // Android's own call says the same words.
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
    await act(async () => usePlayer.setState({ state: "idle" } as never));
    await internet(true);
    await settle(5000);
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  /** The line under the bar, as each page drawn has it; the page in front's is the last. */
  const lines = () =>
    screen
      .queryAllByTestId("offline-line", { includeHiddenElements: true })
      .map((l) => l.props.accessibilityLabel as string);
  async function open(url: string) {
    await internet(true);
    await renderRouter(routesOn(os), { initialUrl: "/" });
    await settle(3000);
    await act(async () => router.navigate(url as never));
    await settle(3000);
  }

  it("a prayer's saved copy: Via Fidei isn't answering, drawn and not said; the offline words only while the phone is offline (Pixel F2)", async () => {
    quiet();
    await open("/prayers/our-father");
    const banner = () => screen.getByTestId("item-offline");
    expect(banner()).toHaveTextContent(NO_ANSWER_SAVED);
    expect(banner()).not.toHaveTextContent(/offline/i);
    expect(lines()).toEqual([]);
    // Drawn, as the copy's notice always was: nothing more is said for it.
    expect(said().filter((s) => OFFLINE_WORDS.test(s) || /answering/.test(s))).toEqual([]);
    // The phone goes offline: at once the words of now, where they stand, and nothing is said.
    await internet(false);
    await settle(500);
    expect(banner()).toHaveTextContent(OFFLINE_SAVED);
    expect(said().filter((s) => OFFLINE_WORDS.test(s) || /answering/.test(s))).toEqual([]);
    // Taken as offline: the app's line in the notice's place, held on a prayer's page.
    await settle(OFFLINE_AFTER_MS + 2000);
    expect(screen.queryByTestId("item-offline")).toBeNull();
    expect(lines().at(-1)).toBe(LINE);
    expect(said()).not.toContain(LINE);
    // Back online, Via Fidei still silent: its own words again, and nothing said of the network.
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 3000);
    expect(lines()).toEqual([]);
    expect(banner()).toHaveTextContent(NO_ANSWER_SAVED);
    expect(said().filter((s) => OFFLINE_WORDS.test(s))).toEqual([]);
  });

  it("the Terms & Conditions with no copy kept: Via Fidei isn't answering, said once; offline, its words change where they stand and the line is said in its words", async () => {
    await open("/profile");
    quiet();
    await act(async () => router.navigate("/profile/account/terms"));
    await settle(3000);
    const notice = () => screen.getByTestId("agreement-notice");
    // The notice, then its Try again.
    expect(notice()).toHaveTextContent(NO_ANSWER_NOTHING, { exact: false });
    expect(notice()).not.toHaveTextContent(/offline|needs the internet/i);
    expect(said()).toEqual([NO_ANSWER_NOTHING]);
    expect(lines()).toEqual([]);
    quiet();
    await internet(false);
    await settle(500);
    expect(notice()).toHaveTextContent(en("terms.needsInternet"), { exact: false });
    expect(said()).toEqual([]);
    // Taken as offline: said once, in the words of this page's line (it shows no saved copy).
    await settle(OFFLINE_AFTER_MS + 2000);
    expect(lines().at(-1)).toBe(CONNECT);
    expect(said()).toEqual([CONNECT]);
    quiet();
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 3000);
    expect(said()).toEqual([BACK]);
    expect(notice()).toHaveTextContent(NO_ANSWER_NOTHING, { exact: false });
  });

  it("a line held over Pray along is said in the words of the page in front when the prayer ends: Terms with no copy, never Showing saved copies", async () => {
    await open("/");
    await act(async () => usePlayer.setState({ state: "playing" } as never));
    await internet(false);
    await settle(OFFLINE_AFTER_MS + 3000);
    // Never over a prayer.
    expect(said().filter((s) => s === LINE || s === CONNECT)).toEqual([]);
    await act(async () => router.navigate("/profile/account/terms"));
    await settle(6000);
    expect(said().filter((s) => s === LINE || s === CONNECT)).toEqual([]);
    expect(lines().at(-1)).toBe(CONNECT);
    quiet();
    await act(async () => usePlayer.setState({ state: "idle" } as never));
    await settle(4000);
    // Said once, in the words this page draws.
    expect(said().filter((s) => s === LINE || s === CONNECT)).toEqual([CONNECT]);
    expect(lines().at(-1)).toBe(CONNECT);
    // Back on a page with saved copies, nothing more is said of it.
    await act(async () => router.back());
    await settle(3000);
    expect(said().filter((s) => s === LINE || s === CONNECT)).toEqual([CONNECT]);
  });
});
