/**
 * 1.5 (lane app-parish): My Parish's website is never given up for the run. What could not be
 * shown is told apart: refused by the app's own rules (D, "can't be shown in the app") or not
 * answering (W: the card, why, Open website and Try again) or offline (E). A site that did not
 * answer is tried again by itself, quietly (src/parish/web/recovery.ts: after 5 s, 15 s, a minute,
 * then every 5 minutes; as the tab is shown, as the app comes back and as the internet does),
 * never while the tab is hidden or the app is in the back, by asking the site itself
 * (web/probe.ts), so nothing moves under the screen reader until it answers. The phone's own word
 * that it is offline never stops the site from being tried. A site that showed within 30 days
 * shows before the parish's page has answered and is never reloaded by its details coming again
 * (web/memory.ts), and the last 20 failures are kept for Support.
 *
 * The whole app is gone through as a member does, with what the screen reader says and where it is
 * put (./support/app): every test also holds that nothing said is cut off and nobody is left
 * nowhere.
 */
import { act, fireEvent, screen } from "expo-router/testing-library";

import type { ParishWebsite } from "@/api/types";
import { signedInForTests } from "@/onboarding/gate";
import { parishWebState, sameSite, siteKey, type ParishWebState } from "@/parish/state";
import {
  cleanMemory,
  failureLines,
  forgetParishWeb,
  LOG_MAX,
  messageWith,
  noteFailure,
  noteShown,
  plainWhy,
  recentFailures,
  shownLately,
  supportLinesFor,
  TRUST_MS,
  useParishWeb,
  WHY_MAX,
  type ParishWebFailure,
} from "@/parish/web/memory";
import { siteScope } from "@/parish/web/policy";
import {
  failureKind,
  landing,
  notConnectedError,
  PROBE_TIMEOUT_MS,
  probeSite,
} from "@/parish/web/probe";
import { RETRY_GAPS_MS, retryGap, SAME_TRY_MS } from "@/parish/web/recovery";
import { useSettings, type MyParish } from "@/store/settings";
import {
  comeBack,
  goAway,
  heardAll,
  landedOn,
  listen,
  openAt,
  press,
  quiet,
  said,
  settle,
} from "./support/app";
import { internet } from "./support/network";
import { asked, site as website, newSite } from "./support/site";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("expo-location", () => ({
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(async () => null),
}));
jest.mock("@/api/index", () => jest.requireActual("./support/site").api);

const SITE = "https://btccjax.org/";
const DAY = 24 * 60 * 60 * 1000;
const NOT_ANSWERING =
  "This parish's website isn't answering right now. The app will try again by itself.";
const OFFLINE = "You're offline. Connect to the internet and try again.";
const CANT_SHOW = "This parish's website can't be shown in the app.";

/** Blessed Trinity, as the API sends its page, with its website (or `website` in its place). */
const details = (
  website: ParishWebsite | null = { url: SITE, host: "btccjax.org", secure: true },
) => ({
  id: "cmparishbt",
  type: "parish",
  slug: "blessed-trinity",
  title: "Blessed Trinity Catholic Church",
  url: "https://etviafidei.com/parishes/blessed-trinity",
  body: {
    name: "Blessed Trinity Catholic Church",
    designationLabel: "Parish",
    addressLines: ["10472 Beach Boulevard", "Jacksonville, Florida 32246", "United States"],
    website,
  },
});
const DETAILS = "/items/parish/blessed-trinity";
const MINE: MyParish = {
  id: "cmparishbt",
  slug: "blessed-trinity",
  title: "Blessed Trinity Catholic Church",
  designationLabel: "Parish",
  place: "Jacksonville, Florida",
  country: "United States",
  url: "https://etviafidei.com/parishes/blessed-trinity",
};

/**
 * The parish's site as the quiet tries find it (globalThis.fetch): it does not answer, it answers
 * (with a status, ending at an address), or it holds the request until it is called off.
 */
type Answer = { fails: true } | { hangs: true } | { status: number; url?: string };
const real = globalThis.fetch;
let answer: Answer;
let tried: { url: string; init: RequestInit }[];
const tries = () => tried.filter((t) => t.url.startsWith("https://btccjax.org")).length;

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  newSite();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  answer = { fails: true };
  tried = [];
  globalThis.fetch = jest.fn(async (url: unknown, init: RequestInit = {}) => {
    tried.push({ url: String(url), init });
    const now = answer;
    if ("hangs" in now) {
      return new Promise<Response>((_resolve, reject) =>
        init.signal?.addEventListener("abort", () => reject(new Error("aborted"))),
      );
    }
    if ("fails" in now) throw new TypeError("Network request failed");
    return { status: now.status, url: now.url ?? String(url) } as Response;
  }) as typeof fetch;
  await act(async () => {
    signedInForTests();
    forgetParishWeb();
    useSettings.setState({ locale: "en", church: "roman", myParish: null });
  });
  website.answers[DETAILS] = details();
});
afterEach(() => {
  globalThis.fetch = real;
  jest.restoreAllMocks();
});

const webview = () => screen.getByTestId("parish-webview");
/** Blessed Trinity is My Parish, and the tab is opened. */
async function openMine() {
  await act(async () => useSettings.setState({ myParish: MINE }));
  await openAt("/parish");
}
/** The first page fails twice (tried once more by itself in between): when it gave up. */
async function siteFails(nativeEvent: Record<string, unknown> = { code: -1004 }) {
  const error = { url: SITE, domain: "NSURLErrorDomain", ...nativeEvent };
  await act(async () => webview().props.onError({ nativeEvent: error }));
  await act(async () => webview().props.onError({ nativeEvent: error }));
  const at = Date.now();
  await settle();
  return at;
}
/** Lets the clock run until `ms` after `from`. */
const until = async (from: number, ms: number) => settle(from + ms - Date.now());
const memory = () => useParishWeb.getState();

describe("the rules (pure)", () => {
  it("the quiet tries wait 5 s, 15 s, a minute, then 5 minutes each time", () => {
    expect(RETRY_GAPS_MS).toEqual([5_000, 15_000, 60_000, 300_000]);
    expect([0, 1, 2, 3, 4, 50, -1].map(retryGap)).toEqual([
      5_000, 15_000, 60_000, 300_000, 300_000, 300_000, 5_000,
    ]);
    expect(SAME_TRY_MS).toBe(3_000);
  });

  it("what a failure is: the rules' own, the site's, or the phone's connection", () => {
    const fail = (kind: "blocked" | "unreachable", answered: boolean, notConnected = false) => ({
      kind,
      answered,
      notConnected,
    });
    expect(failureKind(fail("blocked", true), false)).toBe("blocked");
    // The site answered (a 5xx): it is the site's, whatever the phone says.
    expect(failureKind(fail("unreachable", true), false)).toBe("unreachable");
    expect(failureKind(fail("unreachable", false, true), true)).toBe("offline");
    expect(failureKind(fail("unreachable", false), false)).toBe("offline");
    expect(failureKind(fail("unreachable", false), true)).toBe("unreachable");
  });

  it("only an error that says the phone has no connection is one", () => {
    for (const code of [-1009, -1018, -1020]) {
      expect(notConnectedError({ domain: "NSURLErrorDomain", code })).toBe(true);
    }
    for (const code of [-1001, -1003, -1004, -1005, -1200]) {
      expect(notConnectedError({ domain: "NSURLErrorDomain", code })).toBe(false);
    }
    expect(notConnectedError({ code: -2, description: "net::ERR_INTERNET_DISCONNECTED" })).toBe(
      true,
    );
    expect(notConnectedError({ code: -2, description: "net::ERR_NAME_NOT_RESOLVED" })).toBe(false);
  });

  it("a first page that ends elsewhere: in the site, or a site the web view takes in, is fine", () => {
    const scopes = [siteScope(SITE)!];
    expect(landing("https://btccjax.org/home", scopes)).toEqual({ ok: true });
    expect(landing("https://www.btccjax.org/", scopes)).toEqual({ ok: true });
    // A start redirect to another site is taken in by the web view (up to three).
    expect(landing("https://dioceseofstaugustine.example/btc", scopes)).toEqual({ ok: true });
    expect(landing("http://btccjax.org/", scopes)).toMatchObject({ ok: false, kind: "blocked" });
    expect(landing("https://www.facebook.com/btccjax", scopes)).toMatchObject({
      ok: false,
      kind: "blocked",
      why: "a start redirect to www.facebook.com stays outside",
    });
  });

  it("asking the site: its own answer (no copy on the way, no cookies), a 5xx, none, too late, called off", async () => {
    const scopes = [siteScope(SITE)!];
    answer = { status: 200 };
    expect(await probeSite(SITE, scopes)).toEqual({ ok: true });
    expect(tried[0]!.init).toMatchObject({
      method: "GET",
      credentials: "omit",
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
    });
    // A page of its own that says it is not found still answers: the web view shows it.
    answer = { status: 404 };
    expect(await probeSite(SITE, scopes)).toEqual({ ok: true });
    answer = { status: 503 };
    expect(await probeSite(SITE, scopes)).toEqual({
      ok: false,
      kind: "unreachable",
      why: "HTTP 503",
      answered: true,
    });
    answer = { status: 200, url: "https://www.facebook.com/btccjax" };
    expect(await probeSite(SITE, scopes)).toMatchObject({ ok: false, kind: "blocked" });
    answer = { fails: true };
    expect(await probeSite(SITE, scopes)).toEqual({
      ok: false,
      kind: "unreachable",
      why: "no answer",
      answered: false,
    });
    answer = { hangs: true };
    const late = probeSite(SITE, scopes);
    await act(async () => jest.advanceTimersByTimeAsync(PROBE_TIMEOUT_MS));
    expect(await late).toMatchObject({ ok: false, why: "no answer in 20 s", answered: false });
    const stop = new AbortController();
    const off = probeSite(SITE, scopes, stop.signal);
    stop.abort();
    expect(await off).toBeNull();
  });

  describe("the state", () => {
    const at = (kind: string, url = SITE) => ({ kind, site: siteKey(siteScope(url)!) }) as never;
    const state = (over: Partial<Parameters<typeof parishWebState>[0]> = {}): ParishWebState =>
      parishWebState({
        body: details().body,
        loading: false,
        failure: null,
        trusted: null,
        inApp: true,
        ...over,
      });

    it("one site is one site, however its address is written", () => {
      expect(sameSite("https://btccjax.org/", "https://www.btccjax.org")).toBe(true);
      expect(sameSite("https://btccjax.org/", "http://btccjax.org/home")).toBe(true);
      expect(sameSite("https://btccjax.org/", "https://btc.example/")).toBe(false);
    });

    it("did not answer → W; offline → E; the rules refused it → D (only a site that showed lately is waited for)", () => {
      expect(state({ failure: at("unreachable") })).toMatchObject({ kind: "waiting", url: SITE });
      expect(state({ failure: at("offline") })).toMatchObject({ kind: "offline", url: SITE });
      expect(state({ failure: at("blocked") }).kind).toBe("cantShow");
      expect(state({ failure: at("blocked"), trusted: "https://www.btccjax.org" }).kind).toBe(
        "waiting",
      );
      // Trusted is that site only.
      expect(state({ failure: at("blocked"), trusted: "https://btc.example/" }).kind).toBe(
        "cantShow",
      );
      // A failure of the site the parish had before counts for nothing.
      expect(state({ failure: at("unreachable", "https://old.example/") }).kind).toBe("web");
    });

    it("the site that showed lately stands in while the parish's page has not answered; its answer of none wins", () => {
      const trusted = "https://btccjax.org/";
      for (const loading of [true, false]) {
        expect(state({ body: null, loading, trusted })).toMatchObject({ kind: "web", url: SITE });
      }
      expect(state({ body: { website: undefined }, trusted })).toMatchObject({ kind: "web" });
      expect(state({ body: { website: null }, trusted }).kind).toBe("none");
      expect(state({ body: null, loading: true }).kind).toBe("loading");
      expect(state({ body: null }).kind).toBe("unknown");
      // An http-only site is never shown in the app, trusted or not.
      expect(
        state({
          body: { website: { url: "http://btccjax.org/", secure: false } as never },
          trusted,
        }).kind,
      ).toBe("cantShow");
    });
  });

  describe("the memory", () => {
    const NOW = Date.parse("2026-12-18T16:02:00Z");
    const mem = (over: Record<string, unknown> = {}) =>
      cleanMemory({ parish: "p1", shown: null, failures: [], ...over });
    const failure = (over: Partial<ParishWebFailure> = {}): ParishWebFailure => ({
      ...{ at: NOW, last: NOW, times: 1, host: "btccjax.org", kind: "unreachable" },
      why: "HTTP 503",
      ...over,
    });

    it("trusts a site for 30 days, for its parish only, and not by a clock that was wrong", () => {
      const shown = (at: number) => mem({ shown: { url: SITE, at } });
      expect(shownLately(shown(NOW - TRUST_MS), "p1", NOW)).toBe(SITE);
      expect(shownLately(shown(NOW - TRUST_MS - 1), "p1", NOW)).toBeNull();
      expect(shownLately(shown(NOW - DAY), "p2", NOW)).toBeNull();
      expect(shownLately(shown(NOW + 2 * DAY), "p1", NOW)).toBeNull();
      expect(TRUST_MS).toBe(30 * DAY);
    });

    it("keeps only what is well formed, the last 20", () => {
      expect(cleanMemory("words")).toEqual({ parish: null, shown: null, failures: [] });
      expect(cleanMemory({ parish: 3, shown: { url: SITE }, failures: [{ host: 1 }] })).toEqual({
        parish: null,
        shown: null,
        failures: [],
      });
      const many = Array.from({ length: 25 }, (_, i) => failure({ at: NOW + i, last: NOW + i }));
      const kept = mem({ failures: many }).failures;
      expect(kept).toHaveLength(LOG_MAX);
      expect(kept[0]!.at).toBe(NOW + 5);
      expect(LOG_MAX).toBe(20);
    });

    it("the failures of the last 30 days, newest first, as Support receives them", () => {
      const m = mem({
        failures: [
          failure({ at: NOW - 40 * DAY, last: NOW - 40 * DAY }),
          failure({ at: NOW - 2 * 60_000, last: NOW - 60_000, times: 3, why: "probe: no answer" }),
          failure({ kind: "offline", why: "error NSURLErrorDomain -1009" }),
        ],
      });
      const lines = failureLines(recentFailures(m, "p1", NOW));
      expect(lines).toEqual([
        "[parish-web] 2026-12-18T16:02Z btccjax.org offline: error NSURLErrorDomain -1009",
        "[parish-web] 2026-12-18T16:00Z..2026-12-18T16:01Z x3 btccjax.org unreachable: probe: no answer",
      ]);
      expect(recentFailures(m, "p2", NOW)).toEqual([]);
    });

    it("a reason keeps an address by its host alone, and is short", () => {
      expect(plainWhy("its first page was refused (https://ads.example/track?id=me)")).toBe(
        "its first page was refused (ads.example)",
      );
      expect(plainWhy(`  error\n  ${"x".repeat(200)}`)).toHaveLength(WHY_MAX);
    });

    it("a message carries the lines that fit under it, newest first; the member's words are never cut", () => {
      const lines = ["[parish-web] one", "[parish-web] two"];
      expect(messageWith("Help", lines)).toBe("Help\n\n[parish-web] one\n[parish-web] two");
      expect(messageWith("Help", [])).toBe("Help");
      expect(messageWith("Help", lines, 4 + 2 + 16)).toBe("Help\n\n[parish-web] one");
      expect(messageWith("Help", lines, 10)).toBe("Help");
      const long = "w".repeat(4990);
      expect(messageWith(long, lines)).toBe(long);
    });

    it("notes: a failure that repeats in a row is one entry; another parish starts over", async () => {
      await act(async () => useSettings.setState({ myParish: MINE }));
      noteFailure(MINE.id, { host: "btccjax.org", kind: "unreachable", why: "HTTP 503" }, NOW);
      noteFailure(MINE.id, { host: "btccjax.org", kind: "unreachable", why: "HTTP 503" }, NOW + 1);
      noteFailure(MINE.id, { host: "btccjax.org", kind: "offline", why: "x" }, NOW + 2);
      expect(memory().failures.map((f) => [f.kind, f.times])).toEqual([
        ["unreachable", 2],
        ["offline", 1],
      ]);
      noteShown(MINE.id, SITE, NOW);
      expect(memory().shown).toEqual({ url: SITE, at: NOW });
      noteFailure("another", { host: "x.example", kind: "unreachable", why: "y" }, NOW);
      expect(memory()).toMatchObject({ parish: "another", shown: null });
      expect(memory().failures).toHaveLength(1);
    });

    it("the memory follows My Parish: another parish, or none, and it is gone", async () => {
      await act(async () => useSettings.setState({ myParish: MINE }));
      noteShown(MINE.id, SITE);
      await act(async () => useSettings.setState({ myParish: { ...MINE, title: "Renamed" } }));
      expect(memory().shown?.url).toBe(SITE);
      await act(async () => useSettings.setState({ myParish: { ...MINE, id: "other" } }));
      expect(memory()).toEqual(
        expect.objectContaining({ parish: null, shown: null, failures: [] }),
      );
      await act(async () => useSettings.setState({ myParish: MINE }));
      noteShown(MINE.id, SITE);
      await act(async () => useSettings.setState({ myParish: null }));
      expect(memory().shown).toBeNull();
    });

    it("a request to Support carries the same lines each time it is sent", async () => {
      await act(async () => useSettings.setState({ myParish: MINE }));
      noteFailure(MINE.id, { host: "btccjax.org", kind: "unreachable", why: "HTTP 503" });
      const first = supportLinesFor("request-1");
      expect(first).toHaveLength(1);
      noteFailure(MINE.id, { host: "btccjax.org", kind: "offline", why: "x" });
      expect(supportLinesFor("request-1")).toEqual(first);
      expect(supportLinesFor("request-2")).toHaveLength(2);
      await act(async () => useSettings.setState({ myParish: null }));
      expect(supportLinesFor("request-3")).toEqual([]);
    });
  });
});

describe("a site that does not answer (W)", () => {
  it("is waited for, never given up: the card says so once, after its name, with Open website and Try again", async () => {
    await openMine();
    quiet();
    await siteFails();
    expect(screen.getByTestId("parish-waiting")).toHaveTextContent(NOT_ANSWERING, { exact: false });
    expect([landedOn(), said()]).toEqual(["my-parish-title", [NOT_ANSWERING]]);
    expect(screen.queryByTestId("parish-webview")).toBeNull();
    expect(screen.queryByText(CANT_SHOW)).toBeNull();
    const open = screen.getByRole("button", { name: "Open website" });
    expect(open.props.accessibilityHint).toBe("Opens in your browser.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    // Open website, then Try again: in the order they are read.
    const ids = screen
      .getAllByTestId(/^parish-(open-website|retry)$/)
      .map((e) => e.props.testID as string);
    expect(ids).toEqual(["parish-open-website", "parish-retry"]);
    // What went wrong is kept for Support: when, the host, and what it was.
    expect(memory().failures).toEqual([
      expect.objectContaining({
        host: "btccjax.org",
        kind: "unreachable",
        why: "error NSURLErrorDomain -1004",
        times: 1,
      }),
    ]);
  });

  it("is tried again quietly after 5 s, 15 s, a minute, then every 5 minutes: nothing is said, nothing moves", async () => {
    await openMine();
    const at = await siteFails();
    quiet();
    const expected: [number, number][] = [
      [4_990, 0],
      [5_010, 1],
      [19_990, 1],
      [20_010, 2],
      [79_990, 2],
      [80_010, 3],
      [379_990, 3],
      [380_010, 4],
      [679_990, 4],
      [680_010, 5],
      [980_010, 6],
    ];
    for (const [ms, count] of expected) {
      await until(at, ms);
      expect([ms, tries()]).toEqual([ms, count]);
    }
    expect([landedOn(), said()]).toEqual([undefined, []]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    // The quiet tries are one entry of the log, counted.
    expect(memory().failures.at(-1)).toMatchObject({ why: "probe: no answer", times: 6 });
  });

  it("answers again: the web view loads it, the screen reader is put on its name, and its page is said once it has loaded", async () => {
    await openMine();
    const at = await siteFails();
    await until(at, 5_010);
    expect(tries()).toBe(1);
    quiet();
    answer = { status: 200 };
    await until(at, 20_010);
    expect(tries()).toBe(2);
    expect(webview().props.source).toEqual({ uri: SITE });
    await settle();
    expect(landedOn()).toBe("parish-web-heading");
    await act(async () =>
      webview().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    await settle();
    expect(said()).toEqual(["Blessed Trinity loaded"]);
    // Shown: trusted from now.
    expect(memory().shown).toEqual({ url: SITE, at: expect.any(Number) });
  });

  it("Try again loads the site itself at once, and the screen reader goes with it", async () => {
    await openMine();
    await siteFails();
    quiet();
    await press("parish-retry");
    await settle();
    expect(webview().props.source).toEqual({ uri: SITE });
    expect(landedOn()).toBe("parish-web-heading");
    expect(tries()).toBe(0);
  });

  it("nothing is tried while the tab is hidden; shown again, it is tried at once", async () => {
    await openMine();
    const at = await siteFails();
    await until(at, 3_500);
    await fireEvent.press(screen.getByRole("tab", { name: "Explore" }));
    await settle(600_000);
    expect(tries()).toBe(0);
    await fireEvent.press(screen.getByRole("tab", { name: "My Parish" }));
    await settle();
    expect(tries()).toBe(1);
  });

  it("nothing is tried while the app is in the back; back in front, it is tried at once", async () => {
    await openMine();
    const at = await siteFails();
    await until(at, 3_500);
    await goAway();
    await settle(600_000);
    expect(tries()).toBe(0);
    await comeBack();
    await settle();
    expect(tries()).toBe(1);
  });

  it("a try on its way is called off as the app goes to the back", async () => {
    await openMine();
    const at = await siteFails();
    answer = { hangs: true };
    await until(at, 5_010);
    expect(tries()).toBe(1);
    const signal = tried.at(-1)!.init.signal!;
    expect(signal.aborted).toBe(false);
    await goAway();
    await settle();
    expect(signal.aborted).toBe(true);
    // Its end changes nothing.
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
  });

  it("the internet back: it is tried at once (twice in a moment is one try)", async () => {
    await openMine();
    const at = await siteFails();
    await until(at, 3_500);
    await internet(false);
    expect(tries()).toBe(0);
    await internet(true);
    await internet(true);
    expect(tries()).toBe(1);
    answer = { status: 200 };
    await internet(false);
    await settle(SAME_TRY_MS);
    await internet(true);
    await settle();
    expect(webview()).toBeTruthy();
  });

  it("nothing at all from the site in a minute is W, never D", async () => {
    await openMine();
    expect(webview()).toBeTruthy();
    await settle(60_000);
    expect(screen.getByTestId("parish-waiting")).toHaveTextContent(NOT_ANSWERING, { exact: false });
    expect(memory().failures[0]).toMatchObject({ why: "nothing from the site in 60 s" });
  });

  it("an HTTP 5xx is the site's, whatever the phone says", async () => {
    await openMine();
    await internet(false);
    for (let i = 0; i < 2; i++) {
      await act(async () =>
        webview().props.onHttpError({ nativeEvent: { url: SITE, statusCode: 503 } }),
      );
    }
    await settle();
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    expect(memory().failures[0]).toMatchObject({ kind: "unreachable", why: "HTTP 503" });
  });
});

describe("offline (E)", () => {
  it("the phone's word alone never stops the site: it is tried", async () => {
    await internet(false);
    await openMine();
    expect(webview().props.source).toEqual({ uri: SITE });
    expect(screen.queryByText(OFFLINE)).toBeNull();
  });

  it("the site tried with no connection: the offline notice; Try again asks the site and says it again; the internet back shows it", async () => {
    await internet(false);
    await openMine();
    quiet();
    await siteFails({ code: -1009 });
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
    expect(said()).toEqual([OFFLINE]);
    expect(memory().failures[0]).toMatchObject({ kind: "offline" });
    quiet();
    await press("parish-retry");
    await settle();
    // Still offline: said again, and the screen reader stays on Try again.
    expect([landedOn(), said()]).toEqual([undefined, [OFFLINE]]);
    expect(tries()).toBe(1);
    answer = { status: 200 };
    await settle(SAME_TRY_MS);
    await internet(true);
    await settle();
    expect(webview().props.source).toEqual({ uri: SITE });
    expect(landedOn()).toBe("parish-web-heading");
  });

  it("no answer and the phone says it is offline: offline; online again with the site still silent: not answering, said after the parish's name", async () => {
    await openMine();
    await internet(false);
    await act(async () => webview().props.onError({ nativeEvent: { url: SITE, code: -1001 } }));
    await act(async () => webview().props.onError({ nativeEvent: { url: SITE, code: -1001 } }));
    await settle();
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
    // The quiet try finds the phone online again, and the site still silent: a new reason.
    await settle(SAME_TRY_MS);
    quiet();
    await internet(true);
    await settle();
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    expect([landedOn(), said()]).toEqual(["my-parish-title", [NOT_ANSWERING]]);
    expect(heardAll().slice(-2)).toEqual(["focus:my-parish-title", `said:${NOT_ANSWERING}`]);
    // Failing the same way again changes nothing, and says nothing.
    quiet();
    await settle(400_000);
    expect([landedOn(), said()]).toEqual([undefined, []]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
  });
});

/**
 * 1.5 join of the lanes app-parish and app-data: the app says once, for every page, that the phone
 * has gone offline (src/offline/OfflineLine.tsx). E says it for itself, with what to do; the app's
 * own line then shows but is not said again, on this tab or another, nor when the phone is back.
 */
describe("E and the app's own offline line", () => {
  const LINE = "You're offline. Showing saved copies.";
  const BACK = "You're back online.";

  it("E's words are the telling: the line shows, and is not said over E, on another tab, or when the phone is back", async () => {
    await openMine();
    quiet();
    await internet(false);
    await siteFails({ code: -1009 });
    await settle(5_000);
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
    expect(screen.getByTestId("offline-line")).toHaveTextContent(LINE);
    expect([landedOn(), said()]).toEqual(["my-parish-title", [OFFLINE]]);
    await fireEvent.press(screen.getByRole("tab", { name: "Explore" }));
    await settle(5_000);
    await internet(true);
    await settle(5_000);
    expect(screen.queryByTestId("offline-line")).toBeNull();
    expect(said()).not.toContain(LINE);
    expect(said()).not.toContain(BACK);
  });

  it("with the parish's website shown, going offline is said once by the app, as on any page, and so is its return", async () => {
    await openMine();
    await act(async () =>
      webview().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    await settle();
    quiet();
    await internet(false);
    await settle(5_000);
    expect(webview().props.source).toEqual({ uri: SITE });
    expect(said()).toEqual([LINE]);
    await internet(true);
    await settle(5_000);
    expect(said()).toEqual([LINE, BACK]);
  });
});

describe("refused by the app's own rules (D)", () => {
  const redirectTo = (url: string) =>
    act(async () =>
      webview().props.onShouldStartLoadWithRequest({
        url,
        isTopFrame: true,
        navigationType: "other",
      }),
    );

  it("a first page that goes to a site never shown here: D, and nothing is tried by itself", async () => {
    await openMine();
    quiet();
    await redirectTo("https://www.facebook.com/btccjax");
    await settle();
    expect(screen.getByText(CANT_SHOW)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open website" })).toBeTruthy();
    expect(screen.queryByTestId("parish-waiting")).toBeNull();
    await settle(600_000);
    expect(tries()).toBe(0);
    expect(memory().failures[0]).toMatchObject({
      kind: "blocked",
      why: "a start redirect to www.facebook.com stays outside",
    });
    // Try again loads it at once.
    await press("parish-retry");
    await settle();
    expect(webview()).toBeTruthy();
  });

  it("a site that showed here lately: taken for a passing refusal (W), tried again until its own site answers", async () => {
    noteShown(MINE.id, SITE, Date.now() - 3 * DAY);
    await openMine();
    await redirectTo("https://www.facebook.com/btccjax");
    const at = Date.now();
    await settle();
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    answer = { status: 200, url: "https://www.facebook.com/btccjax" };
    await until(at, 5_010);
    expect(tries()).toBe(1);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    answer = { status: 200 };
    await until(at, 20_010);
    expect(webview()).toBeTruthy();
  });
});

describe("a site that showed on this phone in the last 30 days", () => {
  it("is known from its page's load end (not Android's end of a failed load) or from its page drawn", async () => {
    await openMine();
    await act(async () => {
      webview().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Webpage not available" } });
      webview().props.onError({
        nativeEvent: { url: SITE, code: -2, description: "net::ERR_NAME_NOT_RESOLVED" },
      });
    });
    await settle();
    expect(memory().shown).toBeNull();
    expect(memory().failures).toEqual([]);
    await act(async () =>
      webview().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    await settle();
    expect(memory().shown).toMatchObject({ url: SITE });
  });

  it("shows before the parish's page has answered, and is never loaded again when it comes (its address written another way)", async () => {
    noteShown(MINE.id, SITE, Date.now() - 3 * DAY);
    website.failing = "offline";
    await openMine();
    const site = webview();
    expect(site.props.source).toEqual({ uri: SITE });
    const handle = site.props.handle as { reload: jest.Mock };
    await act(async () =>
      site.props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    // The parish's page comes once the internet is back, its address written another way.
    website.failing = null;
    website.answers[DETAILS] = details({
      url: "https://www.btccjax.org",
      host: "www.btccjax.org",
      secure: true,
    });
    await internet(false);
    await internet(true);
    await settle();
    expect(webview().props.handle).toBe(handle);
    expect(webview().props.source).toEqual({ uri: SITE });
    expect(handle.reload).not.toHaveBeenCalled();
  });

  it("a page that showed is never loaded again by the tab shown again, the app back or its details a day later", async () => {
    await openMine();
    await act(async () =>
      webview().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    await settle();
    const handle = webview().props.handle as { reload: jest.Mock };
    await fireEvent.press(screen.getByRole("tab", { name: "Explore" }));
    await settle(25 * 60 * 60 * 1000);
    await fireEvent.press(screen.getByRole("tab", { name: "My Parish" }));
    await settle();
    await comeBack();
    await settle();
    expect(webview().props.handle).toBe(handle);
    expect(handle.reload).not.toHaveBeenCalled();
    expect(tries()).toBe(0);
  });

  it("after 30 days it is not: with no parish page, the card and why", async () => {
    noteShown(MINE.id, SITE, Date.now() - 31 * DAY);
    website.failing = "offline";
    await openMine();
    expect(screen.queryByTestId("parish-webview")).toBeNull();
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
  });
});

describe("nothing of the parish's page on this phone, and no answer (E with no site yet)", () => {
  it("the card and the offline notice, said once after its name; the page is asked again quietly after 5 s, 15 s, a minute, 5 minutes", async () => {
    website.failing = "offline";
    // The page is asked for as the tab opens, and gets no answer at once.
    const at = Date.now();
    await openMine();
    await settle();
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
    expect(landedOn()).toBe("my-parish-title");
    expect(said()).toEqual([OFFLINE]);
    const first = asked(DETAILS);
    quiet();
    const expected: [number, number][] = [
      [4_900, 0],
      [5_200, 1],
      [19_900, 1],
      [20_300, 2],
      [79_900, 2],
      [80_300, 3],
      [379_900, 3],
      [380_300, 4],
      [680_300, 5],
    ];
    for (const [ms, count] of expected) {
      await until(at, ms);
      expect([ms, asked(DETAILS) - first]).toEqual([ms, count]);
    }
    expect([landedOn(), said()]).toEqual([undefined, []]);
    // Nothing of the site is tried: there is none yet.
    expect(tries()).toBe(0);
  });

  it("the page comes by itself with its website: the site shows, and the reader is put on its name", async () => {
    website.failing = "offline";
    await openMine();
    await settle();
    const at = Date.now();
    quiet();
    website.failing = null;
    await until(at, 5_010);
    await settle();
    expect(webview().props.source).toEqual({ uri: SITE });
    expect(landedOn()).toBe("parish-web-heading");
    expect(said()).toEqual([]);
  });

  it("it comes with no website: the notice goes, and the reader is put on the parish's name", async () => {
    website.failing = "offline";
    website.answers[DETAILS] = details(null);
    await openMine();
    await settle();
    quiet();
    website.failing = null;
    await internet(false);
    await internet(true);
    await settle();
    expect(screen.queryByTestId("parish-offline")).toBeNull();
    expect(screen.getByTestId("parish-no-website")).toBeTruthy();
    expect(landedOn()).toBe("my-parish-title");
  });

  it("Try again asks for the page: no answer again is said again; another reason speaks for itself, after the parish's name", async () => {
    website.failing = "offline";
    await openMine();
    await settle();
    quiet();
    await press("parish-retry");
    await settle();
    expect([landedOn(), said()]).toEqual([undefined, [OFFLINE]]);
    quiet();
    website.failing = "server_error";
    await press("parish-retry");
    await settle();
    expect(screen.queryByTestId("parish-offline")).toBeNull();
    expect(screen.getByTestId("load-problem")).toBeTruthy();
    expect(landedOn()).toBe("my-parish-title");
    expect(said()).toHaveLength(1);
  });

  it("nothing is asked while the tab is hidden; shown again, at once", async () => {
    website.failing = "offline";
    await openMine();
    await settle(3_500);
    const first = asked(DETAILS);
    await fireEvent.press(screen.getByRole("tab", { name: "Explore" }));
    await settle(600_000);
    expect(asked(DETAILS)).toBe(first);
    await fireEvent.press(screen.getByRole("tab", { name: "My Parish" }));
    await settle();
    expect(asked(DETAILS)).toBe(first + 1);
  });
});
