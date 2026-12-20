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
import { act, fireEvent, renderRouter, screen, within } from "expo-router/testing-library";
import { AccessibilityInfo, StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import type { ParishWebsite } from "@/api/types";
import { usePlayer } from "@/audio";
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
import { FIRST_LOAD_MAX_MS, FIRST_LOAD_TIMEOUT_MS } from "@/parish/web/config";
import { DIALOGS_BACK_JS, QUIET_DIALOGS_JS } from "@/parish/web/guard";
import {
  prayerHeard,
  RETRY_GAPS_MS,
  retryGap,
  SAME_TRY_MS,
  useQuietRetries,
} from "@/parish/web/recovery";
import { useSettings, type MyParish } from "@/store/settings";
import {
  comeBack,
  goAway,
  heardAll,
  landedOn,
  listen,
  onDevice,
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
/**
 * Round 4: no answer while the phone is online, and nothing of the parish's page here (E with no
 * site yet): Via Fidei is not answering, never "You're offline".
 */
const NO_ANSWER = "Via Fidei isn't answering right now. Please try again in a little while.";
const CANT_SHOW = "This parish's website can't be shown in the app.";
/** The card's heading: the parish's name (1.5.1: named, or held over a prayer). */
const CARD_HEADING = "my-parish-title";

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
/** 1.5.1 round 2: the site's screen left under the card that came by itself over a prayer. */
const underCard = () => screen.queryByTestId("parish-web-behind", { includeHiddenElements: true });
/**
 * 1.5.1 round 3 (Android device R2-1): what makes a view hold its own children on Android (React
 * Native's new renderer: a stacking context), for a view and every view around it. One of these
 * changing takes the views under it out and puts them back, and TalkBack's cursor with them.
 */
const HOLDS = [
  "pointerEvents",
  "collapsable",
  "importantForAccessibility",
  "accessibilityElementsHidden",
  "aria-hidden",
  "accessible",
  "nativeID",
  "accessibilityViewIsModal",
  "aria-modal",
  "removeClippedSubviews",
] as const;
const STYLE_HOLDS = ["opacity", "transform", "zIndex", "overflow", "display", "elevation"] as const;
type Held = { type: unknown; props: { [key: string]: unknown }; parent: Held | null };
function holders(node: Held) {
  const out: Record<string, unknown>[] = [];
  for (let n: Held | null = node; n; n = n.parent) {
    if (typeof n.type !== "string") continue;
    const style = (StyleSheet.flatten(n.props.style as StyleProp<ViewStyle>) ?? {}) as Record<
      string,
      unknown
    >;
    const held: Record<string, unknown> = { view: n.type };
    for (const k of HOLDS) if (n.props[k] !== undefined) held[k] = n.props[k];
    for (const k of STYLE_HOLDS) if (style[k] !== undefined) held[k] = style[k];
    out.push(held);
  }
  return out;
}
/**
 * 1.5 review (PARISH-1): a quiet try that finds the site answering loads it out of sight first;
 * its page is there (its load end), and only then does it take the card's place: once what was
 * said before has been heard (src/a11y/heard.ts), drawn at the end of a settle and named in the
 * next.
 */
async function drawnOutOfSight() {
  const tried = screen.getByTestId("parish-webview-trial", { includeHiddenElements: true });
  expect(tried.props.source).toEqual({ uri: SITE });
  await act(async () =>
    tried.props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
  );
  for (let s = 0; s < 12 && !screen.queryByTestId("parish-webview"); s++) await settle();
  await settle();
}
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

  it("a prayer prayed aloud holds the site back; a paused one does not (nothing of it is heard)", () => {
    const states = [
      "idle",
      "preparing",
      "playing",
      "paused",
      "waiting",
      "finished",
      "stopped",
      "error",
    ] as const;
    expect(states.filter(prayerHeard)).toEqual(["preparing", "playing", "waiting"]);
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
    // 1.5 review (PARISH-4): as long as the web view's first page.
    expect(await late).toMatchObject({ ok: false, why: "no answer in 60 s", answered: false });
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

    // 1.5 review (PARISH-6): an address with a ")" in its path kept its query and fragment.
    it("never an address's query or fragment, whatever its path holds; not even one kept before", () => {
      const refused = "its first page was refused (x.example)";
      expect(
        plainWhy("its first page was refused (https://x.example/p(1)?email=a@b.example&t=abc#me)"),
      ).toBe(refused);
      expect(plainWhy("its first page was refused (http://x.example/a(b)c/d)e?f=g)")).toBe(refused);
      // What 1.5's first builds kept: cleaned as it is sent.
      const kept = "its first page was refused (x.example)?email=a@b.example&t=abc)";
      expect(plainWhy(kept)).toBe(refused);
      const lines = failureLines([
        { at: NOW, last: NOW, times: 1, host: "x.example", kind: "blocked", why: kept },
      ]);
      expect(lines).toEqual([`[parish-web] 2026-12-18T16:02Z x.example blocked: ${refused}`]);
      // The reasons the app gives are left as they are, with the "?" of an address it could not
      // read (round 1, a nit: that "?" and the bracket after it were taken for a query).
      for (const why of [
        "HTTP 503",
        "error NSURLErrorDomain -1004",
        "error -2 net::ERR_NAME_NOT_RESOLVED",
        "probe: no answer in 60 s",
        "a start redirect to www.facebook.com stays outside",
        "its https address sends it back to http",
        "nothing from the site in 60 s",
        "its first page not there in 5 min",
        "its first page was refused (?)",
        "a start redirect to ? stays outside",
        "its first page was refused (about:)",
      ]) {
        expect(plainWhy(why)).toBe(why);
      }
      // A query or a fragment is still never kept, whatever comes in it or after it.
      for (const [kept, sent] of [
        ["its first page was refused (x.example)?email=a@b.example)", refused],
        ["its first page was refused (x.example)?q=(1)&email=a@b.example)", refused],
        ["its first page was refused (x.example)#me", refused],
        ["refused (?email=a@b.example)", "refused ("],
      ]) {
        expect(plainWhy(kept!)).toBe(sent);
      }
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

  // Round 8 repair (lane quiet): its words are never said over a prayer. 1.5.1 (lane parish): nor
  // its name: the card, a page of its own that came by itself, is drawn only until the prayer ends.
  it("fails by itself while Pray along prays: nothing said, the reader not moved; as the prayer ends, the card's name, then its words, once", async () => {
    await openMine();
    await act(async () => usePlayer.setState({ state: "playing" }));
    try {
      await settle(9000);
      quiet();
      await siteFails();
      expect(screen.getByTestId("parish-waiting")).toHaveTextContent(NOT_ANSWERING, {
        exact: false,
      });
      // Round 2 (F1): the site's screen stays under the card until the card has been named.
      expect(underCard()).toBeTruthy();
      await settle(5000);
      expect(heardAll()).toEqual([]);
      await act(async () => usePlayer.setState({ state: "finished" }));
      await settle(2000);
      expect(heardAll()).toEqual([`focus:${CARD_HEADING}`, `said:${NOT_ANSWERING}`]);
      expect(underCard()).toBeNull();
    } finally {
      await act(async () => usePlayer.setState({ state: "idle" }));
    }
    await settle(3000);
    expect(said()).toEqual([NOT_ANSWERING]);
  });

  // 1.5.1 round 3 (Android device R2-1, R2-5): TalkBack's cursor stays on the site's heading as the
  // card comes over it, so nothing is said: the heading and every view around it keep what they
  // hold (only the screen's place changes). And the kept screen has no Back meanwhile.
  it("fails by itself while Pray along prays: the site's heading and every view around it hold what they held (TalkBack keeps its cursor), and the screen under the card has no Back", async () => {
    await openMine();
    await act(async () => usePlayer.setState({ state: "playing" }));
    try {
      await settle(9000);
      quiet();
      const heading = screen.getByTestId("parish-web-heading", { includeHiddenElements: true });
      const before = holders(heading);
      expect(before.length).toBeGreaterThan(3);
      expect(within(screen.getByTestId("screen-parish")).getByTestId("header-back")).toBeTruthy();
      await siteFails();
      expect(underCard()).toBeTruthy();
      expect(screen.getByTestId("parish-web-heading", { includeHiddenElements: true })).toBe(
        heading,
      );
      expect(holders(heading)).toEqual(before);
      expect(
        within(underCard()!).queryByTestId("header-back", { includeHiddenElements: true }),
      ).toBeNull();
      await settle(5000);
      expect(heardAll()).toEqual([]);
    } finally {
      await act(async () => usePlayer.setState({ state: "idle" }));
    }
  });

  // 1.5.1 (lane parish): what the member opened is named as before, a prayer or not.
  it("opened while Pray along prays, the site failing at once: the card is named as it comes (the member opened the tab)", async () => {
    await act(async () => usePlayer.setState({ state: "playing" }));
    try {
      await openMine();
      quiet();
      await siteFails();
      await settle(1000);
      expect(landedOn()).toBe(CARD_HEADING);
      // Its words still wait for the prayer (round 8).
      expect(said()).toEqual([]);
    } finally {
      await act(async () => usePlayer.setState({ state: "idle" }));
    }
  });

  // 1.5.1 (lane parish, Android tablet A5): never a blank page while the site's first page comes.
  it("while the site's first page comes: 'Loading' under a turning circle, drawn only (never said, never stood on), until the page shows", async () => {
    await openMine();
    quiet();
    const loading = () =>
      screen.queryByTestId("parish-web-loading", { includeHiddenElements: true });
    expect(loading()!.props).toEqual(
      expect.objectContaining({
        pointerEvents: "none",
        importantForAccessibility: "no-hide-descendants",
        accessibilityElementsHidden: true,
      }),
    );
    expect(loading()).toHaveTextContent("Loading");
    expect(
      screen.queryByTestId("parish-web-loading-circle", { includeHiddenElements: true }),
    ).toBeTruthy();
    // Out of every screen reader's reach.
    expect(screen.queryByTestId("parish-web-loading")).toBeNull();
    // Its first try failed, and it is tried once more (a 502, a site that hangs): still there.
    const error = { url: SITE, domain: "NSURLErrorDomain", code: -1004 };
    await act(async () => webview().props.onError({ nativeEvent: error }));
    await settle(3000);
    expect(loading()).toBeTruthy();
    expect(said()).toEqual([]);
    // Its page shows: gone.
    await act(async () =>
      webview().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    await settle(1000);
    expect(loading()).toBeNull();
  });

  it("with Reduce Motion: 'Loading' without the turning circle (1.5.1)", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    await openMine();
    await settle();
    expect(
      screen.queryByTestId("parish-web-loading", { includeHiddenElements: true }),
    ).toHaveTextContent("Loading");
    expect(
      screen.queryByTestId("parish-web-loading-circle", { includeHiddenElements: true }),
    ).toBeNull();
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
    // Loaded out of sight first: the card stays, and nothing is said or moved meanwhile.
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    expect([landedOn(), said()]).toEqual([undefined, []]);
    await drawnOutOfSight();
    expect(webview().props.source).toEqual({ uri: SITE });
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
    await settle(300);
    expect(webview().props.source).toEqual({ uri: SITE });
    // 1.5 round 6: named once its first page is there (a site that fails at once again leaves the
    // name to the card).
    await act(async () =>
      webview().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    await settle();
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

  // 1.5 polish (the verifier's V4b): a try called off because the tab or the app was left was no
  // try. Back within 2 s, the site is tried at once, as on every return; it was put off until the
  // next 5-minute gap had passed from when the try was called off (298 s).
  const away = {
    tab: {
      leave: () => fireEvent.press(screen.getByRole("tab", { name: "Explore" })),
      back: () => fireEvent.press(screen.getByRole("tab", { name: "My Parish" })),
    },
    app: { leave: goAway, back: comeBack },
  } as const;
  /** The clock runs a second at a time (each try's end drawn before the next), as on a phone. */
  const stepUntil = async (from: number, ms: number) => {
    while (Date.now() < from + ms) await settle(Math.min(1_000, from + ms - Date.now()));
  };
  const trialView = () =>
    screen.queryByTestId("parish-webview-trial", { includeHiddenElements: true });
  it.each([
    ["the tab", "asks the site", "tab"],
    ["the app", "asks the site", "app"],
    ["the tab", "loads it out of sight", "tab"],
    ["the app", "loads it out of sight", "app"],
  ] as const)(
    "%s left for 2 s while the fourth try %s (a 5-minute gap): back, it is tried at once",
    async (_name, how, which) => {
      await openMine();
      const at = await siteFails();
      await stepUntil(at, 80_010);
      expect(tries()).toBe(3);
      answer = how === "asks the site" ? { hangs: true } : { status: 200 };
      await stepUntil(at, 380_010);
      expect(tries()).toBe(4);
      const signal = tried.at(-1)!.init.signal!;
      // On its way: still asking, or its page still loading where nobody sees it.
      await stepUntil(at, 400_010);
      expect(how === "asks the site" ? !signal.aborted : trialView() !== null).toBe(true);
      quiet();
      await away[which].leave();
      await settle(2_000);
      expect(tries()).toBe(4);
      expect(trialView()).toBeNull();
      await away[which].back();
      await settle();
      expect(tries()).toBe(5);
      // Quietly: nothing is said, and the card stays.
      expect(said()).toEqual([]);
      expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    },
  );

  it("left a second after a try began, back a second later: tried at once all the same", async () => {
    await openMine();
    const at = await siteFails();
    await stepUntil(at, 80_010);
    answer = { hangs: true };
    await stepUntil(at, 380_010);
    expect(tries()).toBe(4);
    await settle(1_000);
    await away.tab.leave();
    await settle(1_000);
    answer = { fails: true };
    await away.tab.back();
    await settle();
    expect(tries()).toBe(5);
    // The gaps go on as they were: the next try 5 minutes after the one made at once.
    const back = Date.now();
    await stepUntil(back, 290_000);
    expect(tries()).toBe(5);
    await stepUntil(back, 305_000);
    expect(tries()).toBe(6);
  });

  // 1.5 polish, round 2 (the verifier's PS-flips and PS-app-twice): with a try called off counted
  // as no try, every return made a new one, and with it a new page loaded out of sight: five quick
  // flips, five tries. A try begun at once (not the one its gap brought) that is called off holds
  // the next one back until 3 s after that leave. The first return still makes up the gap's own
  // try at once; then it is one try in each 3 s, and a return that was held is tried as the 3 s
  // end, if the tab is still shown and the app in front. Round 3: as the 3 s end whenever the
  // next gap ends; in round 2 it waited for the gap, up to 5 minutes (the tests after these).
  /** The tries still on their way: from the fourth on (the first three failed at once). */
  const live = () =>
    tried
      .filter((t) => t.url.startsWith("https://btccjax.org"))
      .slice(3)
      .filter((t) => !t.init.signal?.aborted).length;
  it("quick flips of the tab (a second away, a second back): tried at once, then once in each 3 s", async () => {
    await openMine();
    const at = await siteFails();
    await stepUntil(at, 80_010);
    answer = { hangs: true };
    await stepUntil(at, 380_010);
    expect(tries()).toBe(4);
    quiet();
    const counts: number[] = [];
    for (let i = 0; i < 5; i++) {
      await away.tab.leave();
      await settle(1_000);
      await away.tab.back();
      await settle(1_000);
      counts.push(tries());
    }
    // Was [5, 6, 7, 8, 9].
    expect(counts).toEqual([5, 5, 6, 6, 7]);
    // One try on its way, quietly, and the card stays.
    expect(live()).toBe(1);
    expect(said()).toEqual([]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
  });

  it("the app sent to the back twice in a second: tried at once, then as the 3 s end; the gaps go on", async () => {
    await openMine();
    const at = await siteFails();
    await stepUntil(at, 80_010);
    answer = { hangs: true };
    await stepUntil(at, 380_010);
    expect(tries()).toBe(4);
    quiet();
    await goAway();
    await settle(200);
    await comeBack();
    await settle(200);
    // The gap's own try, called off, made up at once.
    expect(tries()).toBe(5);
    await goAway();
    const left = Date.now();
    await settle(200);
    await comeBack();
    await settle(1_000);
    // Held: not a third try within the second (it was).
    expect(tries()).toBe(5);
    expect(live()).toBe(0);
    answer = { fails: true };
    await until(left, SAME_TRY_MS - 10);
    expect(tries()).toBe(5);
    // Still in front as the 3 s end: tried then, once, quietly.
    await until(left, SAME_TRY_MS + 10);
    expect(tries()).toBe(6);
    expect(said()).toEqual([]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    // It was a try like any other: the next comes 5 minutes after it.
    const tried6 = Date.now();
    await stepUntil(tried6, 295_000);
    expect(tries()).toBe(6);
    await stepUntil(tried6, 305_000);
    expect(tries()).toBe(7);
  });

  it("back within 3 s of leaving a try begun at once, then away again before they end: nothing held is left behind", async () => {
    await openMine();
    const at = await siteFails();
    await stepUntil(at, 80_010);
    answer = { hangs: true };
    await stepUntil(at, 380_010);
    quiet();
    await away.tab.leave();
    await settle(1_000);
    await away.tab.back();
    await settle(500);
    expect(tries()).toBe(5);
    await away.tab.leave();
    await settle(1_000);
    await away.tab.back();
    await settle(1_000);
    // Held (it was tried here).
    expect(tries()).toBe(5);
    await away.tab.leave();
    // Hidden as the 3 s end: nothing is tried while hidden.
    await settle(10_000);
    expect(tries()).toBe(5);
    // Back after they have passed: tried at once.
    await away.tab.back();
    await settle();
    expect(tries()).toBe(6);
    expect(live()).toBe(1);
    expect(said()).toEqual([]);
  });

  // 1.5 polish, round 3 (the verifier's HN-app, HN-first and HG-net): a return that was held was
  // tried only as the next gap ended, in the 5-minute phase minutes later (219 s, 234 s and 228 s
  // after it), not as the 3 s ended. Now it is tried as they end; then the gaps go on.
  /**
   * The fourth try failed at 380 s, so its gap brings the next at 680 s. Held since `left`: tried
   * as the 3 s end, quietly, with the card kept; a try like any other, the next comes 5 minutes
   * after it.
   */
  const triedAsThe3sEnd = async (left: number) => {
    await until(left, SAME_TRY_MS - 10);
    expect(tries()).toBe(5);
    await until(left, SAME_TRY_MS + 10);
    expect(tries()).toBe(6);
    expect(said()).toEqual([]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    const tried6 = Date.now();
    await stepUntil(tried6, 295_000);
    expect(tries()).toBe(6);
    await stepUntil(tried6, 305_000);
    expect(tries()).toBe(7);
  };
  it("the app in front a minute after a failed try (5-minute phase), sent back a second after its try began, in front a second later: tried as the 3 s end", async () => {
    await openMine();
    const at = await siteFails();
    await stepUntil(at, 380_010);
    expect(tries()).toBe(4);
    await goAway();
    await stepUntil(at, 440_010);
    quiet();
    answer = { hangs: true };
    await comeBack();
    await settle(1_000);
    expect(tries()).toBe(5);
    const signal = tried.at(-1)!.init.signal!;
    await goAway();
    const left = Date.now();
    await settle(1_000);
    expect(signal.aborted).toBe(true);
    answer = { fails: true };
    await comeBack();
    await settle(1_000);
    // Held: not tried at once, but as the 3 s end (not at 680 s, 236 s later).
    expect(tries()).toBe(5);
    await triedAsThe3sEnd(left);
  });

  it("the internet back makes a try (5-minute phase); the tab left a second later and shown again a second after: tried as the 3 s end", async () => {
    await openMine();
    const at = await siteFails();
    await stepUntil(at, 380_010);
    expect(tries()).toBe(4);
    await stepUntil(at, 439_010);
    quiet();
    // A moment without a network (shorter than OFFLINE_AFTER_MS: nothing is said of it).
    await internet(false);
    await settle(1_000);
    answer = { hangs: true };
    await internet(true);
    await settle(1_000);
    expect(tries()).toBe(5);
    await away.tab.leave();
    const left = Date.now();
    await settle(1_000);
    answer = { fails: true };
    await away.tab.back();
    await settle(1_000);
    expect(tries()).toBe(5);
    await triedAsThe3sEnd(left);
  });

  it("the internet back while a return is held (5-minute phase): tried as the 3 s end too, not when the gap ends", async () => {
    await openMine();
    const at = await siteFails();
    await stepUntil(at, 380_010);
    await away.tab.leave();
    await stepUntil(at, 440_010);
    quiet();
    answer = { hangs: true };
    await away.tab.back();
    await settle(1_000);
    expect(tries()).toBe(5);
    await away.tab.leave();
    const left = Date.now();
    await settle(1_000);
    answer = { fails: true };
    await internet(false);
    await away.tab.back();
    await settle(1_000);
    await internet(true);
    await settle(500);
    // The return and the internet's: both held.
    expect(tries()).toBe(5);
    await triedAsThe3sEnd(left);
  });

  // 1.5 round 4 (the verifier's A2b): the try that a hold's end brings is not the one its gap
  // brought, so leaving it a second after it began holds the next return as any other such leave
  // does: not tried at once, but as 3 s pass from that leave. (Taken for the gap's own, it was
  // made up at once on the return, and every other test still passed.)
  it("a try made as a hold ends, left a second into it and the tab shown a second later: held again, tried as 3 s pass from that leave", async () => {
    await openMine();
    const at = await siteFails();
    await stepUntil(at, 380_010);
    expect(tries()).toBe(4);
    await stepUntil(at, 440_000);
    quiet();
    await away.tab.leave();
    await settle(10_000);
    answer = { hangs: true };
    await away.tab.back();
    await settle(1_000);
    expect(tries()).toBe(5);
    await away.tab.leave();
    const left = Date.now();
    await settle(1_000);
    await away.tab.back();
    await settle(500);
    expect(tries()).toBe(5);
    // Tried as the 3 s end: a try begun as a hold ends, and still on its way.
    await until(left, SAME_TRY_MS + 10);
    expect(tries()).toBe(6);
    await settle(1_000);
    await away.tab.leave();
    const leftAgain = Date.now();
    await settle(1_000);
    answer = { fails: true };
    await away.tab.back();
    await settle(100);
    // Held: not at once…
    expect(tries()).toBe(6);
    await until(leftAgain, SAME_TRY_MS - 10);
    expect(tries()).toBe(6);
    // …but as 3 s pass from that leave, once, quietly, the card kept.
    await until(leftAgain, SAME_TRY_MS + 10);
    expect(tries()).toBe(7);
    expect(said()).toEqual([]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
  });

  // …but a failure that Try again brought is no return. W's Try again loads the site afresh (the
  // wait stops while it is on screen), so when it fails the quiet tries go on from that failure
  // (here the 5-minute gap). E's Try again only asks the site, the card staying: a quiet try
  // already due keeps its time (the old gap's end), unless that comes less than 3 s after the
  // failure; it cannot begin then, and the next is set its gap after the failure (the E tests
  // below). A hold that ends within 3 s of it does not stop them either: a timer whose try cannot
  // begin sets the next. (Round 3: timed by the hold's end alone, that try found the failure too
  // recent, and nothing was ever tried again.)
  it.each([
    ["while a return's try is on its way", false],
    ["while a return is held", true],
  ] as const)(
    "W's Try again %s, failing at once: the next quiet try comes 5 minutes after it",
    async (_name, heldFirst) => {
      await openMine();
      const at = await siteFails();
      await stepUntil(at, 380_010);
      await away.tab.leave();
      await stepUntil(at, 440_010);
      answer = { hangs: true };
      await away.tab.back();
      await settle(1_000);
      expect(tries()).toBe(5);
      if (heldFirst) {
        await away.tab.leave();
        await settle(500);
        await away.tab.back();
        await settle(500);
        expect(tries()).toBe(5);
      }
      quiet();
      await press("parish-retry");
      await settle(200);
      expect(webview().props.source).toEqual({ uri: SITE });
      answer = { fails: true };
      const failed = await siteFails();
      expect(screen.getByTestId("parish-waiting")).toBeTruthy();
      await stepUntil(failed, 295_000);
      expect(tries()).toBe(5);
      await stepUntil(failed, 305_000);
      expect(tries()).toBe(6);
    },
  );

  it("E's Try again while a return is held, its asking failing: the next quiet try comes 5 minutes after it (round 2: never)", async () => {
    await internet(false);
    await openMine();
    quiet();
    const at = await siteFails({ code: -1009 });
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
    await stepUntil(at, 80_010);
    answer = { hangs: true };
    await stepUntil(at, 380_010);
    expect(tries()).toBe(4);
    // The fourth try called off: the gaps go on from the third (80 s), so the hold ends last.
    await goAway();
    await settle(1_000);
    await comeBack();
    await settle(1_000);
    expect(tries()).toBe(5);
    await goAway();
    await settle(500);
    await comeBack();
    await settle(500);
    expect(tries()).toBe(5);
    answer = { fails: true };
    quiet();
    await press("parish-retry");
    await settle(200);
    // E's Try again asks the site itself (a sixth request): no answer, still offline, said so.
    expect(tries()).toBe(6);
    expect(said()).toEqual([OFFLINE]);
    const failed = Date.now();
    await stepUntil(failed, 295_000);
    expect(tries()).toBe(6);
    await stepUntil(failed, 305_000);
    expect(tries()).toBe(7);
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
  });

  // 1.5 round 4 (the verifier's A16): the same with no hold. E's Try again a second before the
  // fifth quiet try is due, its asking failing: the try due cannot begin (the failure is less than
  // 3 s old), and the next is set from the failure. Round 3's code never tried again (none in
  // 700 s), and a guard that sets the next only for a hold's end would not either.
  it("E's Try again a second before a quiet try is due (no hold), its asking failing: the tries go on, 5 minutes after it and 5 after that", async () => {
    await internet(false);
    await openMine();
    quiet();
    const at = await siteFails({ code: -1009 });
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
    await stepUntil(at, 380_010);
    expect(tries()).toBe(4);
    // The fifth is due 5 minutes after the fourth, at 680 s.
    await stepUntil(at, 679_010);
    expect(tries()).toBe(4);
    answer = { fails: true };
    quiet();
    await press("parish-retry");
    await settle(200);
    // E's Try again asks the site itself (a fifth request): no answer, still offline, said so.
    expect(tries()).toBe(5);
    expect(said()).toEqual([OFFLINE]);
    const failed = Date.now();
    await stepUntil(failed, 295_000);
    expect(tries()).toBe(5);
    await stepUntil(failed, 305_000);
    expect(tries()).toBe(6);
    await stepUntil(failed, 595_000);
    expect(tries()).toBe(6);
    await stepUntil(failed, 605_000);
    expect(tries()).toBe(7);
    expect(said()).toEqual([OFFLINE]);
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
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
    await drawnOutOfSight();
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
    // 1.5 join of the fix lanes data and inboxparish: offline from the start, the app's own line
    // is said once the page has been named (data: launch-offline-copy-not-told-to-screen-reader),
    // here after My Parish's name. E, coming by itself after it on this tab, then stands to be
    // read and is not said again (PARISH-2): "You're offline" is heard once, and the cursor is put
    // on the parish's name.
    // 1.5 round 6: the site's first page still coming, its name (and the line behind it) waits;
    // the site fails at once (not connected), and the card is named in its place: the name once,
    // and E says why (the line, never said here, is not said over it).
    expect(heardAll()).toEqual([]);
    await siteFails({ code: -1009 });
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
    expect(heardAll()).toEqual(["focus:my-parish-title", `said:${OFFLINE}`]);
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
    await drawnOutOfSight();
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

  // 1.5 review (PARISH-2): the site already not answering (W), then the phone goes offline.
  it("W, then the phone goes offline: said once, by the app's line; the cursor stays, and the card too; its return said once", async () => {
    await openMine();
    const at = await siteFails();
    // Past the tries at 5 s and 20 s: the next is a minute away.
    await until(at, 25_000);
    quiet();
    await internet(false);
    for (let s = 0; s < 120; s++) await settle(1000);
    // The try at 80 s found the phone offline: kept for Support as it was, said by nobody.
    expect(tries()).toBe(3);
    expect(memory().failures.at(-1)).toMatchObject({ kind: "offline" });
    expect(heardAll()).toEqual([`said:${LINE}`]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    expect(screen.queryByTestId("parish-offline")).toBeNull();
    quiet();
    await internet(true);
    await settle(5_000);
    expect(heardAll()).toEqual([`said:${BACK}`]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
  });

  // Round 1 (PARISH-2's other path): the site's first page still coming, the phone goes offline.
  // The app's line said it at 2 s; a minute later E came and said it again, with the cursor moved.
  it("the first page still coming, the phone goes offline: said once, by the app's line; E comes when the minute is out, with the cursor on the parish's name, and is not said again", async () => {
    await openMine();
    quiet();
    await settle(1_000);
    await internet(false);
    for (let s = 0; s < 70; s++) await settle(1_000);
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
    expect(memory().failures[0]).toMatchObject({
      kind: "offline",
      why: "nothing from the site in 60 s",
    });
    // 1.5 round 6: the site still coming, its page is named after HEADING_WAIT_MAX_MS (1.5 s).
    expect(heardAll()).toEqual([
      "focus:parish-web-heading",
      `said:${LINE}`,
      "focus:my-parish-title",
    ]);
    // Try again is the member's own question: its answer is said.
    quiet();
    await press("parish-retry");
    await settle();
    expect(said()).toEqual([OFFLINE]);
    // Its answer is said also when the site answers its question and then, on screen, is offline.
    answer = { status: 200 };
    quiet();
    await press("parish-retry");
    await settle();
    expect(webview().props.source).toEqual({ uri: SITE });
    await siteFails({ code: -1009 });
    await settle(2_000);
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
    // 1.5 round 6: the site failed before its page was there, within HEADING_WAIT_MAX_MS: it was
    // never named, and the card's name is the one heard (never begun and cut off).
    expect(heardAll()).toEqual(["focus:my-parish-title", `said:${OFFLINE}`]);
  });

  it("the same with an error that does not name the connection (a time-out) half a minute in", async () => {
    await openMine();
    quiet();
    await internet(false);
    await settle(30_000);
    for (let i = 0; i < 2; i++) {
      await act(async () =>
        webview().props.onError({
          nativeEvent: { url: SITE, domain: "NSURLErrorDomain", code: -1001 },
        }),
      );
    }
    await settle(5_000);
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
    // 1.5 round 6: the site still coming, its page is named after HEADING_WAIT_MAX_MS (1.5 s).
    expect(heardAll()).toEqual([
      "focus:parish-web-heading",
      `said:${LINE}`,
      "focus:my-parish-title",
    ]);
  });

  it("but the line said on another tab is not said here: E coming on this tab says it, once", async () => {
    await act(async () => useSettings.setState({ myParish: MINE }));
    await openAt("/");
    await internet(false);
    await settle(5_000);
    expect(said()).toEqual([LINE]);
    quiet();
    await fireEvent.press(screen.getByRole("tab", { name: "My Parish" }));
    await settle();
    await siteFails({ code: -1004 });
    await settle(5_000);
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
    expect(said()).toEqual([OFFLINE]);
  });

  // 1.5 join of the fix lanes data and inboxparish: the app's line counts as said (for E) only
  // once it is said, not as it is asked for. E coming while the line still waits behind the
  // parish's name is the telling: E is said, and the line is not. Never neither.
  it("E coming while the app's line still waits behind the parish's name: E says it, once, and the line does not", async () => {
    await act(async () => useSettings.setState({ myParish: MINE }));
    await openAt("/");
    quiet();
    await internet(false);
    // The phone's word stands after 2 s (OFFLINE_AFTER_MS): My Parish opens just before, so its
    // name is still to come when the line is asked for, and the line waits behind it.
    await act(async () => jest.advanceTimersByTimeAsync(1_900));
    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "My Parish" })));
    await act(async () => jest.advanceTimersByTimeAsync(200));
    expect(said()).toEqual([]);
    await siteFails({ code: -1009 });
    await settle(5_000);
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
    expect(screen.getByTestId("offline-line")).toHaveTextContent(LINE);
    expect(said()).toEqual([OFFLINE]);
    expect(heardAll().filter((h) => h.startsWith("said:"))).toEqual([`said:${OFFLINE}`]);
  });

  it("W, offline, then Try again: E is its answer, said (the member asked)", async () => {
    await openMine();
    const at = await siteFails();
    await until(at, 25_000);
    await internet(false);
    await settle(10_000);
    quiet();
    await press("parish-retry");
    await settle();
    await siteFails({ code: -1009 });
    await settle(2_000);
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
    // 1.5 round 6: the site failed before its page was there, within HEADING_WAIT_MAX_MS: it was
    // never named, and the card's name is the one heard (never begun and cut off).
    expect(heardAll()).toEqual(["focus:my-parish-title", `said:${OFFLINE}`]);
  });

  // 1.5 polish (the verifier's V6): Try again was asked while online, and the phone went offline a
  // second later. The app's line says so while the site's first page is still coming: that is the
  // answer, heard. When the minute is out, E comes with the one move to the parish's name and stands
  // to be read; it was said a second time, as Try again's answer.
  it("W's Try again, then the phone offline a second later: said once, by the app's line; E comes with one move to the parish's name and is not said again", async () => {
    await openMine();
    const at = await siteFails();
    await until(at, 25_000);
    quiet();
    await press("parish-retry");
    await settle(1_000);
    await internet(false);
    for (let s = 0; s < 70; s++) await settle(1_000);
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
    expect(memory().failures.at(-1)).toMatchObject({
      kind: "offline",
      why: "nothing from the site in 60 s",
    });
    expect(heardAll()).toEqual([
      "focus:parish-web-heading",
      `said:${LINE}`,
      "focus:my-parish-title",
    ]);
    // Asked again (E's own Try again), its answer is said: the line has not spoken since.
    quiet();
    await press("parish-retry");
    await settle();
    expect(said()).toEqual([OFFLINE]);
  });

  it("…but the line said before Try again, with the phone back online since: E coming as its answer is said, once", async () => {
    await openMine();
    const at = await siteFails();
    await until(at, 25_000);
    quiet();
    await internet(false);
    await settle(5_000);
    expect(said()).toEqual([LINE]);
    await internet(true);
    await settle(5_000);
    expect(said()).toEqual([LINE, BACK]);
    quiet();
    await press("parish-retry");
    await settle(1_000);
    // Offline again, and the site's error says so at once: before the line could say it again.
    await internet(false);
    await siteFails({ code: -1009 });
    await settle(5_000);
    expect(screen.getByTestId("parish-offline")).toBeTruthy();
    // 1.5 round 6: the site failed before its page was there, within HEADING_WAIT_MAX_MS: it was
    // never named, and the card's name is the one heard (never begun and cut off).
    expect(heardAll()).toEqual(["focus:my-parish-title", `said:${OFFLINE}`]);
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
    // Try again loads it at once (named once its page is there, or after 1.5 s at most).
    await press("parish-retry");
    await settle();
    expect(webview()).toBeTruthy();
    await settle(600);
    expect(landedOn()).toBe("parish-web-heading");
  });

  it("a refused first page is kept for Support by its host alone: never its query or fragment (PARISH-6)", async () => {
    await openMine();
    // The site's own redirect, nobody tapping: http, to another site, with a ")" in its path.
    await redirectTo("http://ads.example/track(1)?email=a@b.example&t=abc#me");
    await settle();
    expect(screen.getByText(CANT_SHOW)).toBeTruthy();
    expect(memory().failures[0]).toMatchObject({
      kind: "blocked",
      why: "its first page was refused (ads.example)",
    });
    const lines = supportLinesFor("request-parish-6");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/ blocked: its first page was refused \(ads\.example\)$/);
    expect(lines.join("\n")).not.toMatch(/[?#@]|email|track/);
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
    await drawnOutOfSight();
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
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(NO_ANSWER, { exact: false });
  });
});

describe("nothing of the parish's page on this phone, and no answer (E with no site yet)", () => {
  it("the card and the offline notice, said once after its name; the page is asked again quietly after 5 s, 15 s, a minute, 5 minutes", async () => {
    website.failing = "offline";
    // The page is asked for as the tab opens, and gets no answer at once.
    const at = Date.now();
    await openMine();
    await settle();
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(NO_ANSWER, { exact: false });
    expect(landedOn()).toBe("my-parish-title");
    expect(said()).toEqual([NO_ANSWER]);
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

  /**
   * Round 4: Via Fidei not answering while the phone is online; then the phone goes offline.
   * Round 2 (verifier, new problem 1): the app's line is said in the card's own offline words,
   * never "Showing saved copies" over a card that shows no site.
   */
  it("Via Fidei not answering, then the phone offline: the card's words of now where they stand, not said; the app's line says the card's words once, and its return (round 4)", async () => {
    const LINE = "You're offline. Showing saved copies.";
    const BACK = "You're back online.";
    website.failing = "offline";
    await openMine();
    await settle();
    expect(said()).toEqual([NO_ANSWER]);
    expect(screen.getByTestId("parish-offline")).not.toHaveTextContent(/offline/i);
    quiet();
    await internet(false);
    await settle(500);
    // At once, the words of now, and nothing is said for that.
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
    expect(heardAll()).toEqual([]);
    // Taken as offline: the app's line, once, in the card's words (it never said them itself).
    await settle(5_000);
    expect(heardAll()).toEqual([`said:${OFFLINE}`]);
    expect(said()).not.toContain(LINE);
    // Round 3: the line drawn under the card's bar said the same sentence as the line said. Round
    // 7 (iOS final F7): the card draws that very sentence, so the line is not drawn over it: the
    // sentence is drawn once, and read once.
    const hidden = { includeHiddenElements: true };
    const card = screen.getByTestId("screen-parish", hidden);
    expect(within(card).queryByTestId("offline-line", hidden)).toBeNull();
    expect(within(card).getAllByText(OFFLINE, { exact: false, ...hidden })).toHaveLength(1);
    quiet();
    await internet(true);
    await settle(5_000);
    expect(said()).toEqual([BACK]);
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(NO_ANSWER, { exact: false });
    expect(within(card).queryByTestId("offline-line", hidden)).toBeNull();
  });

  // Round 4, round 2: the same, the line held over Pray along and said as the prayer ends here.
  it("Via Fidei not answering, the phone offline while Pray along prays: said in the card's words as the prayer ends, never 'Showing saved copies' (round 4)", async () => {
    const LINE = "You're offline. Showing saved copies.";
    website.failing = "offline";
    await openMine();
    await settle();
    expect(said()).toEqual([NO_ANSWER]);
    quiet();
    // Prayed aloud (the player's own words are not this test's: no prayer is named).
    await act(async () => usePlayer.setState({ state: "playing" }));
    await internet(false);
    await settle(5_000);
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(OFFLINE, { exact: false });
    // Held over the prayer.
    expect(said()).toEqual([]);
    await act(async () => usePlayer.setState({ state: "idle" }));
    await settle(4_000);
    expect(said()).toEqual([OFFLINE]);
    expect(said()).not.toContain(LINE);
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
    // 1.5 round 6: named once its first page is there.
    await act(async () =>
      webview().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    await settle();
    expect(landedOn()).toBe("parish-web-heading");
    expect(said()).toEqual(["Blessed Trinity loaded"]);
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
    expect([landedOn(), said()]).toEqual([undefined, [NO_ANSWER]]);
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

/**
 * 1.5 review (PARISH-1, PARISH-2, PARISH-4): a site whose page answers the quiet try but still does
 * not show in the web view is never a loop between the card and the site. A quiet try that finds
 * it answering loads it out of sight (nobody sees or reaches that web view, and it says nothing);
 * only a page that is there takes the card's place. Within one wait the card is said once and the
 * cursor moved once; the gaps grow, and start again only once the page has shown. Load progress
 * is life for the first page's minute; the quiet try waits as long as the first load does. Each
 * case runs for ten minutes and more, and what was said, where the cursor went and when the site
 * was tried are counted.
 */
describe("no loop between the card and the site (ten minutes and more)", () => {
  const error = { url: SITE, domain: "NSURLErrorDomain", code: -1004 };
  /** The site's web view tried out of sight, if any. */
  const trial = () => screen.queryByTestId("parish-webview-trial", { includeHiddenElements: true });
  const shownView = () => screen.queryByTestId("parish-webview");
  type View = ReturnType<typeof trial>;
  type Meet = (kind: "shown" | "tried", n: number, get: () => View) => Promise<void>;
  /**
   * Lets `seconds` pass a second at a time. Each web view of the site that comes is met once by
   * `meet` (as the site would: it fails, or its page draws): the one on screen, or one tried out
   * of sight, with when it came (in seconds from the start).
   */
  async function run(seconds: number, meet: Meet = async () => undefined) {
    const from = Date.now();
    const at = { shown: [] as number[], tried: [] as number[] };
    const met = new Set<unknown>();
    for (let s = 0; s < seconds; s++) {
      for (const [kind, get] of [
        ["shown", shownView],
        ["tried", trial],
      ] as const) {
        const view = get();
        const handle = view?.props.handle as unknown;
        if (!view || met.has(handle)) continue;
        met.add(handle);
        at[kind].push(Math.round((Date.now() - from) / 1000));
        await meet(kind, at[kind].length, get);
      }
      await settle(1000);
    }
    const heard = heardAll();
    return {
      ...at,
      said: heard.filter((h) => h.startsWith("said:")).map((h) => h.slice(5)),
      moves: heard.filter((h) => h.startsWith("focus:")).map((h) => h.slice(6)),
    };
  }
  /** Each time within `slack` seconds of the one expected. */
  const near = (times: number[], expected: number[], slack = 4) => {
    expect(times).toHaveLength(expected.length);
    times.forEach((t, i) => expect([i, Math.abs(t - expected[i]!) <= slack]).toEqual([i, true]));
  };
  const fails = async (get: () => View) => {
    for (let i = 0; i < 2; i++) {
      const view = get();
      if (view) await act(async () => view.props.onError({ nativeEvent: error }));
    }
  };
  const draws = (view: NonNullable<View>) =>
    act(async () => view.props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }));

  it("its HTML answers, its page never draws: 'not answering' once, the cursor moved once, the gaps grow; out of sight, nobody reaches it", async () => {
    answer = { status: 200 };
    await openMine();
    quiet();
    const r = await run(660);
    // The site on screen once; then tried out of sight 5 s, 15 s, a minute and 5 minutes after
    // each try's minute ran out.
    expect(r.shown).toEqual([0]);
    near(r.tried, [65, 140, 260, 620]);
    expect(tries()).toBe(4);
    expect(r.said).toEqual([NOT_ANSWERING]);
    // 1.5 round 6: its page never there, the site is named after HEADING_WAIT_MAX_MS (1.5 s).
    expect(r.moves).toEqual(["parish-web-heading", "my-parish-title"]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    expect(memory().failures).toEqual([
      expect.objectContaining({
        kind: "unreachable",
        why: "nothing from the site in 60 s",
        times: 4,
      }),
    ]);
    // The one tried now is out of the screen reader's reach, and of the finger's.
    expect(screen.queryByTestId("parish-webview-trial")).toBeNull();
    const box = screen.getByTestId("parish-web-trial", { includeHiddenElements: true });
    expect(box.props).toMatchObject({
      accessibilityElementsHidden: true,
      importantForAccessibility: "no-hide-descendants",
      pointerEvents: "none",
    });
    expect(trial()!.props.source).toEqual({ uri: SITE });
    // Its page draws at last: only now does the site take the card's place, as it is (the same
    // web view, its page not loaded again); the cursor goes to its name, and then its page is said,
    // once (the page drawn out of sight said nothing).
    quiet();
    const drawn = trial()!;
    const handle = drawn.props.handle as { reload: jest.Mock };
    await draws(drawn);
    await settle();
    await settle();
    expect(webview().props.handle).toBe(handle);
    expect(webview().props.source).toEqual({ uri: SITE });
    expect(trial()).toBeNull();
    expect(heardAll()).toEqual(["focus:parish-web-heading", "said:Blessed Trinity loaded"]);
    // Its page ending again says nothing more; nothing was loaded again.
    await draws(webview());
    await settle();
    expect(said()).toEqual(["Blessed Trinity loaded"]);
    expect(handle.reload).not.toHaveBeenCalled();
    expect(memory().shown).toMatchObject({ url: SITE });
  });

  it("the web view fails twice each time while its HTML answers: said once, moved once, and the gaps grow", async () => {
    answer = { status: 200 };
    await openMine();
    quiet();
    const r = await run(660, (_kind, _n, get) => fails(get));
    expect(r.shown).toEqual([0]);
    near(r.tried, [5, 20, 80, 380]);
    expect(r.said).toEqual([NOT_ANSWERING]);
    expect(r.moves).toEqual(["my-parish-title"]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
  });

  it("a site that showed lately, sent elsewhere by its own script each time: it keeps W calmly (said once, moved once, the gaps grow)", async () => {
    noteShown(MINE.id, SITE, Date.now() - 3 * DAY);
    answer = { status: 200 };
    await openMine();
    quiet();
    const r = await run(660, async (_kind, _n, get) => {
      const view = get();
      if (!view) return;
      await act(async () => {
        view.props.onShouldStartLoadWithRequest({
          url: "https://www.facebook.com/btccjax",
          isTopFrame: true,
          navigationType: "other",
        });
      });
    });
    expect(r.shown).toEqual([0]);
    near(r.tried, [5, 20, 80, 380]);
    expect(r.said).toEqual([NOT_ANSWERING]);
    expect(r.moves).toEqual(["my-parish-title"]);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    expect(screen.queryByText(CANT_SHOW)).toBeNull();
    // Nothing opened by itself.
    expect(memory().failures.at(-1)).toMatchObject({ kind: "blocked" });
  });

  it("the site still silent to the quiet try: the same (the control)", async () => {
    await openMine();
    quiet();
    const r = await run(660, async (kind, _n, get) => {
      if (kind === "shown") await fails(get);
    });
    expect(r.shown).toEqual([0]);
    expect(r.tried).toEqual([]);
    expect(tries()).toBe(4);
    expect(r.said).toEqual([NOT_ANSWERING]);
    expect(r.moves).toEqual(["my-parish-title"]);
  });

  // The adversarial verifier's case (round 1, T1): each page loaded on screen fails, and each page
  // tried out of sight draws. The page drawn out of sight was thrown away and loaded on screen a
  // second time, which failed there: the card came back, "not answering" said again and the
  // cursor moved again, every round (6 times in 15 minutes, for as long as the tab stayed open).
  it("drawn out of sight, it comes on screen as it is, never loaded again: said once, moved once to the card and once to the site (15 minutes)", async () => {
    answer = { status: 200 };
    await openMine();
    quiet();
    const drawn: unknown[] = [];
    const r = await run(900, async (kind, _n, get) => {
      const view = get();
      if (!view) return;
      if (kind === "tried") {
        drawn.push(view.props.handle);
        await draws(view);
      } else await fails(get);
    });
    // On screen once, at the start (it failed); tried out of sight once, 5 s later, and that very
    // web view is the site on screen from then on: no page of it was loaded on screen again.
    expect(r.shown).toEqual([0]);
    near(r.tried, [5]);
    expect(tries()).toBe(1);
    expect(drawn).toHaveLength(1);
    expect(webview().props.handle).toBe(drawn[0]);
    expect(r.said).toEqual([NOT_ANSWERING, "Blessed Trinity loaded"]);
    expect(r.moves).toEqual(["my-parish-title", "parish-web-heading"]);
    expect(screen.queryByTestId("parish-waiting")).toBeNull();
    expect(memory().shown).toMatchObject({ url: SITE });
  });

  // Round 1, T1b: a flaky site. A try out of sight that fails says nothing and moves nothing; the
  // next that draws comes on screen as it is.
  it("a try out of sight that fails changes nothing; the next that draws comes on screen as it is", async () => {
    answer = { status: 200 };
    await openMine();
    quiet();
    const r = await run(600, async (kind, n, get) => {
      const view = get();
      if (!view) return;
      if (kind === "shown") return fails(get);
      if (n > 1) return draws(view);
      for (let i = 0; i < 2; i++) {
        const now = get();
        if (now) {
          await act(async () =>
            now.props.onHttpError({ nativeEvent: { url: SITE, statusCode: 503 } }),
          );
        }
      }
    });
    expect(r.shown).toEqual([0]);
    near(r.tried, [5, 20]);
    expect(r.said).toEqual([NOT_ANSWERING, "Blessed Trinity loaded"]);
    expect(r.moves).toEqual(["my-parish-title", "parish-web-heading"]);
    expect(memory().failures.at(-1)).toMatchObject({ kind: "unreachable", why: "HTTP 503" });
  });

  it("Try again while a try loads the site out of sight: the site at once, from its start (the try is called off)", async () => {
    answer = { status: 200 };
    await openMine();
    const at = await siteFails();
    await until(at, 5_010);
    const out = trial()!;
    expect(out).toBeTruthy();
    quiet();
    await press("parish-retry");
    await settle();
    expect(trial()).toBeNull();
    expect(webview().props.handle).not.toBe(out.props.handle);
    expect(webview().props.source).toEqual({ uri: SITE });
    // 1.5 round 6: named once its first page is there.
    await draws(webview());
    await settle();
    expect(landedOn()).toBe("parish-web-heading");
  });

  it.each(["answers", "never answers"] as const)(
    "E's Try again, and the site comes meanwhile out of sight; its question then %s: nothing changes (never loaded twice, never the card over it)",
    async (late) => {
      answer = { status: 200 };
      await openMine();
      // Not connected: E, tried again by itself out of sight 5 s later.
      const at = await siteFails({ code: -1009 });
      expect(screen.getByTestId("parish-offline")).toBeTruthy();
      await until(at, 5_010);
      const out = trial()!;
      expect(out).toBeTruthy();
      // The member's own question is still on its way when the page drawn out of sight comes.
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (release = resolve));
      const plain = globalThis.fetch as jest.Mock;
      const base = plain.getMockImplementation()!;
      plain.mockImplementation(async (url: unknown, init?: RequestInit) => {
        if (late === "never answers" || !String(url).startsWith("https://btccjax.org")) {
          return base(url, init);
        }
        await held;
        return { status: 200, url: String(url) } as Response;
      });
      if (late === "never answers") answer = { hangs: true };
      quiet();
      await press("parish-retry");
      await draws(out);
      for (let s = 0; s < 12 && !shownView(); s++) await settle();
      await settle();
      expect(webview().props.handle).toBe(out.props.handle);
      release();
      await settle(61_000);
      // The same web view, its page said once, the cursor on its name once; no card again.
      expect(webview().props.handle).toBe(out.props.handle);
      expect(screen.queryByTestId("parish-offline")).toBeNull();
      expect(screen.queryByTestId("parish-waiting")).toBeNull();
      expect(heardAll()).toEqual(["focus:parish-web-heading", "said:Blessed Trinity loaded"]);
    },
  );

  it("W's Try again while a page drawn out of sight waits for a prayer: what it had is not brought over the member's own load", async () => {
    await openMine();
    const at = await siteFails();
    answer = { status: 200 };
    await until(at, 5_010);
    await act(async () =>
      usePlayer.setState({ key: "rosary||joyful|", title: "The Rosary", state: "playing" }),
    );
    await draws(trial()!);
    await settle(5_000);
    expect(shownView()).toBeNull();
    await press("parish-retry");
    await settle();
    const fresh = webview();
    // The prayer ends: the page drawn out of sight is gone with its try, and nothing is noted
    // shown before the member's own load has shown.
    await act(async () => usePlayer.setState({ key: null, title: "", state: "idle" }));
    await settle(2_000);
    expect(webview().props.handle).toBe(fresh.props.handle);
    expect(memory().shown).toBeFalsy();
    await draws(webview());
    await settle();
    expect(memory().shown).toMatchObject({ url: SITE });
  });

  it("Try again that fails again: the quiet tries go on from where they were", async () => {
    await openMine();
    const at = await siteFails();
    await until(at, 20_010);
    expect(tries()).toBe(2);
    await press("parish-retry");
    await settle();
    expect(webview()).toBeTruthy();
    const again = await siteFails();
    await until(again, 59_000);
    expect(tries()).toBe(2);
    await until(again, 61_000);
    expect(tries()).toBe(3);
  });

  it("a first page that keeps coming, slowly, is waited for: its progress is life; a minute after the last, W", async () => {
    await openMine();
    quiet();
    for (let i = 1; i <= 4; i++) {
      await settle(50_000);
      await act(async () => webview().props.onLoadProgress({ nativeEvent: { progress: i / 10 } }));
    }
    // 200 s: never cut off while it came (named after HEADING_WAIT_MAX_MS, 1.5 s: round 6).
    expect(screen.queryByTestId("parish-waiting")).toBeNull();
    expect([landedOn(), said()]).toEqual(["parish-web-heading", []]);
    await settle(59_000);
    expect(screen.queryByTestId("parish-waiting")).toBeNull();
    await settle(1_000);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    expect(memory().failures[0]).toMatchObject({ why: "nothing from the site in 60 s" });
  });

  // Round 1 (a nit): progress as life had no end, so a page that only trickled kept a blank web
  // view on screen, with nothing said, for as long as it trickled.
  it("…but not for good: a page that only trickles, still not there after 5 minutes on screen in all, is W (the tab hidden meanwhile is not counted)", async () => {
    expect(FIRST_LOAD_MAX_MS).toBe(5 * 60_000);
    await openMine();
    quiet();
    const more = (p: number) =>
      act(async () => webview().props.onLoadProgress({ nativeEvent: { progress: p } }));
    // 250 s on screen, a little more of it every 50 s.
    for (let i = 1; i <= 5; i++) {
      await settle(50_000);
      await more(i / 100);
    }
    // Ten minutes on another tab: not counted.
    await fireEvent.press(screen.getByRole("tab", { name: "Explore" }));
    await settle(600_000);
    await fireEvent.press(screen.getByRole("tab", { name: "My Parish" }));
    await settle(20_000);
    await more(0.06);
    // 271 s on screen in all: still waited for.
    await settle(27_000);
    expect(screen.queryByTestId("parish-waiting")).toBeNull();
    await settle(3_000);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    expect(memory().failures[0]).toMatchObject({
      kind: "unreachable",
      why: "its first page not there in 5 min",
    });
    // Said once, after its name, as W always is.
    await settle();
    expect(heardAll().slice(-2)).toEqual(["focus:my-parish-title", `said:${NOT_ANSWERING}`]);
    expect(said()).toEqual([NOT_ANSWERING]);
  });

  it("drawn out of sight while a prayer is prayed aloud: the site waits (never over a prayer); paused, nothing of it is heard, and the site comes", async () => {
    await openMine();
    const at = await siteFails();
    answer = { status: 200 };
    await until(at, 5_010);
    await act(async () =>
      usePlayer.setState({ key: "rosary||joyful|", title: "The Rosary", state: "playing" }),
    );
    quiet();
    await draws(trial()!);
    await settle(60_000);
    expect(screen.getByTestId("parish-waiting")).toBeTruthy();
    expect(shownView()).toBeNull();
    expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual([]);
    // Waiting for its next line, or getting it ready: still being prayed aloud.
    for (const state of ["waiting", "preparing", "playing"] as const) {
      await act(async () => usePlayer.setState({ state }));
      await settle(5_000);
      expect([state, shownView()]).toEqual([state, null]);
    }
    // Round 1 (a nit): paused, it held the site back for as long as it stayed paused (15 minutes
    // and more), the card saying the site was not answering though it had drawn.
    await act(async () => usePlayer.setState({ state: "paused" }));
    await settle();
    await settle();
    expect(webview().props.source).toEqual({ uri: SITE });
    expect(landedOn()).toBe("parish-web-heading");
    // One try, on its way all along: none more meanwhile.
    expect(tries()).toBe(1);
  });

  it("the quiet try waits for the site as long as the first page does (a minute)", async () => {
    expect(PROBE_TIMEOUT_MS).toBe(FIRST_LOAD_TIMEOUT_MS);
    await openMine();
    const at = await siteFails();
    // The site's HTML takes 50 s on a slow line: the try still finds it, and loads it.
    answer = { hangs: true };
    await until(at, 5_010);
    expect(tries()).toBe(1);
    const asked = tried.at(-1)!;
    await settle(50_000);
    expect(asked.init.signal!.aborted).toBe(false);
    await settle(10_500);
    expect(asked.init.signal!.aborted).toBe(true);
    expect(memory().failures.at(-1)).toMatchObject({ why: "probe: no answer in 60 s" });
  });
});

// 1.5 polish: a quiet try loads the site out of sight while the card is shown and the screen reader
// is on it. A dialog the site opened meanwhile came over the card (with the system's English "Ok")
// and took VoiceOver into a site nobody sees, at every try. While the view is a quiet try's, the
// page's own dialogs are answered by nobody (guard.ts, run on a page in parish-guard.test.ts);
// on screen, they are the page's own again, and the pages it loads from then on are not quieted.
describe("the site's own dialogs while a quiet try loads it out of sight", () => {
  const trialView = () =>
    screen.getByTestId("parish-webview-trial", { includeHiddenElements: true });
  const before = (view: { props: Record<string, unknown> }) =>
    String(view.props.injectedJavaScriptBeforeContentLoaded);

  it("are answered by nobody until it comes on screen; then they are the page's own again, and stay so", async () => {
    await openMine();
    // On screen from the start: the site's dialogs are its own.
    expect(before(webview())).not.toContain("__vfDialogs");
    const at = await siteFails();
    answer = { status: 200 };
    await until(at, 5_010);
    const tried = trialView();
    // Before the site's own scripts: the quieting, then the guard, whole.
    expect(before(tried).startsWith(QUIET_DIALOGS_JS)).toBe(true);
    expect(before(tried).slice(QUIET_DIALOGS_JS.length)).toMatch(
      /^\(function \(\) \{\n {2}"use strict";\n {2}if \(window\.__vfGuard\)/,
    );
    const handle = tried.props.handle as { injectJavaScript: jest.Mock };
    expect(handle.injectJavaScript).not.toHaveBeenCalled();
    await drawnOutOfSight();
    // The same web view on screen: its page's dialogs given back, once, and no page it loads from
    // now on is quieted.
    expect(webview().props.handle).toBe(handle);
    expect(before(webview())).not.toContain("__vfDialogs");
    expect(handle.injectJavaScript.mock.calls).toEqual([[DIALOGS_BACK_JS]]);
    // A page that began just as it came on screen: given back at its end too (it does nothing on
    // a page that was never quieted).
    await act(async () =>
      webview().props.onLoadEnd({ nativeEvent: { url: `${SITE}mass-times`, title: "Mass Times" } }),
    );
    await settle();
    expect(handle.injectJavaScript.mock.calls).toEqual([[DIALOGS_BACK_JS], [DIALOGS_BACK_JS]]);
  });

  it("a try that fails is gone with its quieting; Try again's web view is on screen from the start: nothing quieted, nothing given back", async () => {
    await openMine();
    const at = await siteFails();
    answer = { status: 200 };
    await until(at, 5_010);
    const tried = trialView();
    expect(before(tried).startsWith(QUIET_DIALOGS_JS)).toBe(true);
    for (let i = 0; i < 2; i++) {
      const view = trialView();
      await act(async () =>
        view.props.onError({ nativeEvent: { url: SITE, domain: "NSURLErrorDomain", code: -1004 } }),
      );
    }
    await settle();
    expect(
      screen.queryByTestId("parish-webview-trial", { includeHiddenElements: true }),
    ).toBeNull();
    await press("parish-retry");
    await settle();
    const view = webview();
    expect(before(view)).not.toContain("__vfDialogs");
    await act(async () =>
      view.props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    await settle();
    expect(
      (view.props.handle as { injectJavaScript: jest.Mock }).injectJavaScript,
    ).not.toHaveBeenCalled();
  });
});

/**
 * 1.5 round 5, lane parish (pixel-r2 F-errorpage, F-transient). On Android, from a failure on, the
 * site is never seen or reached (Chromium draws its own error page; r5-parish.test.tsx holds the
 * cover itself), and the screen that comes as the card and the site take each other's place is
 * named at once (NAMED_AT_ONCE_MS): the one the reader stood on went with TalkBack's cursor, and
 * TalkBack said the first thing it found ("Via Fidei, Home. Button"; the header's Back) about
 * 250 ms later, before the usual naming at 450 ms. iPhone and iPad are named as before.
 */
describe("round 5: the card and the site taking each other's place", () => {
  const PHONE = { os: "android" as const, width: 411, height: 914 };
  /** The web view on screen as it is drawn, reached by the screen reader or not. */
  const drawnView = () => screen.getByTestId("parish-webview", { includeHiddenElements: true });
  const fails = (nativeEvent: Record<string, unknown>) =>
    act(async () => drawnView().props.onError({ nativeEvent: { url: SITE, ...nativeEvent } }));
  const TIMED_OUT = { code: -8, description: "net::ERR_TIMED_OUT" };
  /**
   * The clock in steps of 25 ms, each drawn before the next (as on a phone): what is heard, with
   * when (ms from the start), and when `came()` first held.
   */
  async function timeline(ms: number, came: () => boolean, act0?: () => Promise<unknown>) {
    const from = Date.now();
    let seen = heardAll().length;
    let at: number | null = null;
    const log: string[] = [];
    const look = () => {
      const all = heardAll();
      for (const h of all.slice(seen)) log.push(`${Date.now() - from} ${h}`);
      seen = all.length;
      if (at === null && came()) at = Date.now() - from;
    };
    if (act0) await act0();
    look();
    for (let t = 0; t < ms; t += 25) {
      await act(async () => jest.advanceTimersByTimeAsync(25));
      look();
    }
    return { log, at: at as number | null };
  }
  const moves = (log: string[]) => log.filter((e) => e.includes(" focus:"));
  const when = (entry: string | undefined) => Number(entry?.split(" ")[0]);
  const card = () => screen.queryByTestId("parish-waiting") !== null;
  const offlineCard = () => screen.queryByTestId("parish-offline") !== null;
  const siteBack = () =>
    screen.queryByTestId("parish-waiting", { includeHiddenElements: true }) === null;

  it("Android, the site fails twice: never reached from the first failure on; the card's name at once as it comes (the only move), then W once", async () => {
    await onDevice(PHONE, async () => {
      await openMine();
      quiet();
      await fails(TIMED_OUT);
      // Tried once more by itself: what the web view draws is out of reach (and of sight).
      expect(screen.queryByTestId("parish-webview")).toBeNull();
      expect(drawnView()).toBeTruthy();
      const { log, at } = await timeline(1_500, card, () => fails(TIMED_OUT));
      expect(screen.queryByTestId("parish-webview")).toBeNull();
      expect(at).not.toBeNull();
      expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual(["focus:my-parish-title"]);
      expect(when(moves(log)[0]) - at!).toBeLessThanOrEqual(200);
      const w = log.filter((e) => e.endsWith(`said:${NOT_ANSWERING}`));
      expect(w).toHaveLength(1);
      expect(log.indexOf(w[0]!)).toBeGreaterThan(log.indexOf(moves(log)[0]!));
    });
  });

  it("Android, offline (E): the card's name at once as it comes, the only move; E's words once", async () => {
    await onDevice(PHONE, async () => {
      await openMine();
      quiet();
      const offline = { code: -2, description: "net::ERR_INTERNET_DISCONNECTED" };
      await fails(offline);
      expect(screen.queryByTestId("parish-webview")).toBeNull();
      const { log, at } = await timeline(1_500, offlineCard, () => fails(offline));
      expect(at).not.toBeNull();
      expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual(["focus:my-parish-title"]);
      expect(when(moves(log)[0]) - at!).toBeLessThanOrEqual(200);
      expect(log.filter((e) => e.endsWith(`said:${OFFLINE}`))).toHaveLength(1);
    });
  });

  // Round 6: the site's screen is named once its first page is there (a site that fails at once
  // again leaves the name to the card); meanwhile nothing of the app is in TalkBack's reach, so it
  // says nothing of its own.
  it("Android, W's Try again: the site's name as its page comes (the only move), nothing before it", async () => {
    // TalkBack on (round 5 layout: with no screen reader nothing is out of reach; r5-layout).
    const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
    reader.mockResolvedValue(true);
    try {
      await wPressedAgain();
    } finally {
      reader.mockResolvedValue(false);
    }
  });

  async function wPressedAgain() {
    await onDevice(PHONE, async () => {
      await openMine();
      await fails(TIMED_OUT);
      await fails(TIMED_OUT);
      await settle();
      expect(card()).toBe(true);
      quiet();
      const reach = () =>
        screen.getByTestId("app-in-reach", { includeHiddenElements: true }).props
          .importantForAccessibility as string;
      const { log, at } = await timeline(500, siteBack, () => press("parish-retry"));
      expect(at).not.toBeNull();
      expect(moves(log)).toEqual([]);
      expect(reach()).toBe("no-hide-descendants");
      const drew = await timeline(
        1_000,
        () => true,
        () =>
          act(async () =>
            drawnView().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
          ),
      );
      expect(moves(drew.log).map((e) => e.replace(/^\d+ /, ""))).toEqual([
        "focus:parish-web-heading",
      ]);
      // Its load end counts once nothing has failed after it (300 ms), then drawn (100 ms).
      expect(when(moves(drew.log)[0])).toBeLessThanOrEqual(450);
      expect(reach()).toBe("auto");
    });
  }

  it("Android, a quiet try's page comes on screen by itself: its name at once (the only move)", async () => {
    await onDevice(PHONE, async () => {
      answer = { status: 200 };
      await openMine();
      await fails(TIMED_OUT);
      await fails(TIMED_OUT);
      const at0 = Date.now();
      await settle();
      await until(at0, 5_010);
      const tried = screen.getByTestId("parish-webview-trial", { includeHiddenElements: true });
      quiet();
      const { log, at } = await timeline(2_000, siteBack, () =>
        act(async () =>
          tried.props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
        ),
      );
      expect(at).not.toBeNull();
      expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual(["focus:parish-web-heading"]);
      expect(when(moves(log)[0]) - at!).toBeLessThanOrEqual(200);
    });
  });

  it("Android, E's Try again answered by W (online, the site still silent): the reader on the parish's name by 200 ms, before TalkBack moves itself", async () => {
    await onDevice(PHONE, async () => {
      await openMine();
      const offline = { code: -2, description: "net::ERR_INTERNET_DISCONNECTED" };
      await fails(offline);
      await fails(offline);
      await settle();
      expect(offlineCard()).toBe(true);
      quiet();
      const { log, at } = await timeline(1_500, card, () => press("parish-retry"));
      expect(at).not.toBeNull();
      expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual(["focus:my-parish-title"]);
      expect(when(moves(log)[0]) - at!).toBeLessThanOrEqual(200);
      expect(log.filter((e) => e.endsWith(`said:${NOT_ANSWERING}`))).toHaveLength(1);
    });
  });

  it("Android: the tab left as the card came, before it was named; come back to, it is named as any page is (450 ms)", async () => {
    await onDevice(PHONE, async () => {
      await openMine();
      await fails(TIMED_OUT);
      await fails(TIMED_OUT);
      await act(async () => jest.advanceTimersByTimeAsync(50));
      await fireEvent.press(screen.getByTestId("tab-my-content"));
      await settle(2_000);
      quiet();
      const { log } = await timeline(1_000, card, () =>
        fireEvent.press(screen.getByTestId("tab-parish")),
      );
      expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual(["focus:my-parish-title"]);
      expect(when(moves(log)[0])).toBeGreaterThanOrEqual(400);
    });
  });

  it("iPhone: as before, the card named 450 ms after it comes", async () => {
    await openMine();
    quiet();
    await act(async () =>
      drawnView().props.onError({
        nativeEvent: { url: SITE, code: -1001, domain: "NSURLErrorDomain" },
      }),
    );
    const { log, at } = await timeline(1_500, card, () =>
      act(async () =>
        drawnView().props.onError({
          nativeEvent: { url: SITE, code: -1001, domain: "NSURLErrorDomain" },
        }),
      ),
    );
    expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual(["focus:my-parish-title"]);
    expect(when(moves(log)[0]) - at!).toBeGreaterThanOrEqual(400);
  });

  // Round 5 repair (verify r5-parish): a later page of a site that showed fails on Android (a
  // link, offline). Its E card is what the member's own move brought: before the repair, the app's
  // line having said earlier that the phone was offline (PARISH-2's rule, meant for a first page
  // still coming) kept E's words unsaid, and the member was moved off the page with no reason.
  const LINE = "You're offline. Showing saved copies.";
  const LINK = "https://btccjax.org/bulletin";
  async function siteShown() {
    // No prayer paused (a test before left Pray along paused: the app's line waits over a prayer).
    await act(async () => usePlayer.setState({ key: null, title: "", state: "idle" }));
    await openMine();
    await act(async () =>
      drawnView().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
    await settle(2_000);
    expect(screen.queryByTestId("parish-webview")).not.toBeNull();
  }
  const linkStarts = () =>
    act(async () => drawnView().props.onLoadStart({ nativeEvent: { url: LINK } }));
  /** Android's order: the failed load's end, then its error. */
  const linkFails = () =>
    act(async () => {
      drawnView().props.onLoadEnd({ nativeEvent: { url: LINK, title: "" } });
      drawnView().props.onError({
        nativeEvent: { url: LINK, code: -106, description: "net::ERR_INTERNET_DISCONNECTED" },
      });
    });
  /** The phone goes offline while the site is read: the app's own line says so (once). */
  async function lineSaysOffline() {
    quiet();
    await internet(false);
    await settle(3_000);
    expect(heardAll()).toEqual([`said:${LINE}`]);
    quiet();
  }
  const heard = (log: string[]) => log.map((e) => e.replace(/^\d+ /, ""));

  it("Android, the app's line said the phone is offline, then a link is tapped and fails: E, the name at once, then E's words once", async () => {
    await onDevice(PHONE, async () => {
      await siteShown();
      await lineSaysOffline();
      await act(async () => jest.advanceTimersByTimeAsync(1_000));
      const { log, at } = await timeline(3_000, offlineCard, async () => {
        await linkStarts();
        await linkFails();
      });
      expect(at).not.toBeNull();
      expect(screen.queryByTestId("parish-webview")).toBeNull();
      expect(heard(log)).toEqual(["focus:my-parish-title", `said:${OFFLINE}`]);
      expect(when(moves(log)[0]) - at!).toBeLessThanOrEqual(200);
    });
  });

  it("Android, the same with the link's start never seen: E's words still said once, after the name", async () => {
    await onDevice(PHONE, async () => {
      await siteShown();
      await lineSaysOffline();
      const { log, at } = await timeline(3_000, offlineCard, linkFails);
      expect(at).not.toBeNull();
      expect(heard(log)).toEqual(["focus:my-parish-title", `said:${OFFLINE}`]);
    });
  });

  it("Android, the link tapped first, the line said meanwhile, then the link fails: the line was its answer, E stands to be read", async () => {
    await onDevice(PHONE, async () => {
      await siteShown();
      await linkStarts();
      await lineSaysOffline();
      const { log, at } = await timeline(3_000, offlineCard, linkFails);
      expect(at).not.toBeNull();
      expect(heard(log)).toEqual(["focus:my-parish-title"]);
    });
  });

  it("Android, nothing said before it (online as far as the app knows): E's words once, after the name", async () => {
    await onDevice(PHONE, async () => {
      await siteShown();
      quiet();
      const { log, at } = await timeline(2_000, offlineCard, async () => {
        await linkStarts();
        await linkFails();
      });
      expect(at).not.toBeNull();
      expect(heard(log)).toEqual(["focus:my-parish-title", `said:${OFFLINE}`]);
    });
  });

  // Verify r5-parish (nit, mutant M13): `&& !settled()` in onHttpError was untested. Without it a
  // later page answered with an HTTP 500 covered the site for good: blank, unreachable, no card.
  for (const os of ["ios", "android"] as const) {
    it(`${os}: a later page answered with an HTTP 500 leaves the site seen and reachable, and no card comes`, async () => {
      await onDevice({ ...PHONE, os }, async () => {
        await siteShown();
        quiet();
        await act(async () => {
          drawnView().props.onLoadStart({ nativeEvent: { url: LINK } });
          drawnView().props.onHttpError({ nativeEvent: { url: LINK, statusCode: 500 } });
          drawnView().props.onLoadEnd({ nativeEvent: { url: LINK, title: "Error" } });
        });
        await settle(2_000);
        expect(screen.queryByTestId("parish-webview")).not.toBeNull();
        expect(screen.queryByTestId("parish-waiting")).toBeNull();
        expect(screen.queryByTestId("parish-offline")).toBeNull();
        const cover = screen.getByTestId("parish-webview-cover", { includeHiddenElements: true });
        expect(cover.props.pointerEvents).toBe("auto");
        expect(cover.props.importantForAccessibility).not.toBe("no-hide-descendants");
        expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual([]);
      });
    });
  }
});

/**
 * 1.5 round 6 (verify r5-parish, heard on the Pixel with 0cb84f32): the site failed at once
 * (twice, the card 80 ms later), after the site's screen had been named. TalkBack began "Blessed
 * Trinity Catholic Church, btccjax.org. Heading" and was cut off after "Blessed Trinity" by the
 * card's own name. Now the site's screen is named once its first page is there (Screen
 * `settling`), or after HEADING_WAIT_MAX_MS at most: a site that fails before then is never named,
 * and the card's name is the one heard, once and whole, then why.
 */
describe("round 6: a site that fails at once is not named before the card", () => {
  const PHONE = { os: "android" as const, width: 411, height: 914 };
  const view = () => screen.getByTestId("parish-webview", { includeHiddenElements: true });
  const ERROR = {
    android: { code: -1, description: "net::ERR_TUNNEL_CONNECTION_FAILED" },
    ios: { code: -1004, domain: "NSURLErrorDomain" },
  } as const;
  const fails = (os: "ios" | "android") =>
    act(async () => view().props.onError({ nativeEvent: { url: SITE, ...ERROR[os] } }));
  const loads = () =>
    act(async () =>
      view().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );
  /**
   * The app on Explore, then My Parish's tab pressed (the screen reader stays on the tab): from
   * the press, every 25 ms for `ms`, what is heard with when, and `then[t]` done at `t` ms.
   */
  async function fromTheTab(ms: number, then: Record<number, () => Promise<unknown>> = {}) {
    await act(async () => usePlayer.setState({ key: null, title: "", state: "idle" }));
    await act(async () => useSettings.setState({ myParish: MINE }));
    await openAt("/");
    await settle(1_000);
    quiet();
    const from = Date.now();
    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "My Parish" })));
    const log: string[] = [];
    let seen = 0;
    for (let t = 0; t < ms; t += 25) {
      const due = then[t];
      if (due) await due();
      await act(async () => jest.advanceTimersByTimeAsync(25));
      for (const h of heardAll().slice(seen)) log.push(`${Date.now() - from} ${h}`);
      seen = heardAll().length;
    }
    return log;
  }
  const moves = (log: string[]) =>
    log.filter((e) => e.includes(" focus:")).map((e) => e.replace(/^\d+ /, ""));
  const when = (log: string[], entry: string) =>
    Number(log.find((e) => e.endsWith(entry))?.split(" ")[0]);

  for (const os of ["android", "ios"] as const) {
    it(`${os}: the site fails at once, twice: the card's name is the only move (said once, never cut off), then W once`, async () => {
      await onDevice({ ...PHONE, os }, async () => {
        // As on the Pixel: the first failure before the name was due (450 ms), the second after.
        const log = await fromTheTab(3_000, { 300: () => fails(os), 700: () => fails(os) });
        expect(screen.getByTestId("parish-waiting")).toBeTruthy();
        expect(moves(log)).toEqual(["focus:my-parish-title"]);
        const w = log.filter((e) => e.endsWith(`said:${NOT_ANSWERING}`));
        expect(w).toHaveLength(1);
        expect(log.indexOf(w[0]!)).toBeGreaterThan(
          log.indexOf(log.find((e) => e.includes(" focus:"))!),
        );
      });
    });

    it(`${os}: a site whose first page comes at 800 ms is named then (not at 450 ms), once, then "… loaded" once`, async () => {
      await onDevice({ ...PHONE, os }, async () => {
        const log = await fromTheTab(3_000, { 800: loads });
        expect(moves(log)).toEqual(["focus:parish-web-heading"]);
        const named = when(log, "focus:parish-web-heading");
        // Its load end counts once no error follows (300 ms), and it is then drawn (100 ms).
        expect(named).toBeGreaterThanOrEqual(800);
        expect(named).toBeLessThanOrEqual(1_250);
        expect(log.filter((e) => e.endsWith("said:Blessed Trinity loaded"))).toHaveLength(1);
        expect(when(log, "said:Blessed Trinity loaded")).toBeGreaterThan(named);
      });
    });

    it(`${os}: a site still coming is named after HEADING_WAIT_MAX_MS (1.5 s), once; when it fails long after, the card is named then`, async () => {
      await onDevice({ ...PHONE, os }, async () => {
        const log = await fromTheTab(1_600);
        expect(moves(log)).toEqual(["focus:parish-web-heading"]);
        expect(when(log, "focus:parish-web-heading")).toBeGreaterThanOrEqual(1_500);
        quiet();
        await settle(20_000);
        await fails(os);
        await fails(os);
        await settle(2_000);
        expect(screen.getByTestId("parish-waiting")).toBeTruthy();
        expect(heardAll()).toEqual(["focus:my-parish-title", `said:${NOT_ANSWERING}`]);
      });
    });

    it(`${os}: a site that has shown is named as any page is when its tab is come back to (450 ms)`, async () => {
      await onDevice({ ...PHONE, os }, async () => {
        await fromTheTab(1_500, { 100: loads });
        await fireEvent.press(screen.getByRole("tab", { name: "Explore" }));
        await settle(2_000);
        quiet();
        await act(async () => fireEvent.press(screen.getByRole("tab", { name: "My Parish" })));
        await act(async () => jest.advanceTimersByTimeAsync(400));
        expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual([]);
        await act(async () => jest.advanceTimersByTimeAsync(100));
        expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual([
          "focus:parish-web-heading",
        ]);
      });
    });
  }

  // Round 6 (verify r5-parish, mutant I2-swap-ignores-front): the at-once naming of a swap is only
  // for a swap seen in front. The card that came while another tab was in front is named as any
  // page is when the tab is come back to (TalkBack is on the tab then, and says it).
  it("android: the card came while another tab was in front: come back to, it is named at 450 ms, not at once", async () => {
    await onDevice(PHONE, async () => {
      await fromTheTab(1_600);
      await fireEvent.press(screen.getByRole("tab", { name: "Explore" }));
      await settle(2_000);
      await fails("android");
      await fails("android");
      await settle(2_000);
      expect(screen.getByTestId("parish-waiting", { includeHiddenElements: true })).toBeTruthy();
      quiet();
      await act(async () => fireEvent.press(screen.getByRole("tab", { name: "My Parish" })));
      await act(async () => jest.advanceTimersByTimeAsync(400));
      expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual([]);
      await act(async () => jest.advanceTimersByTimeAsync(100));
      expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual(["focus:my-parish-title"]);
    });
  });
});

describe("the scheduler itself (useQuietRetries)", () => {
  // 1.5 round 4 (the verifier's third leftover): without `if (!going.current)` after a timer's
  // try, the timer was set again at 0 ms on every turn while that try was on its way, a busy loop
  // for as long as a try hangs (up to a minute on a phone). The screen tests could not see it
  // (each settle draws once, and they all passed), so here the hook is drawn alone and its turns
  // are counted: one turn of the hook for each time it set its timer again.
  it("while a try hangs, it sets nothing more: no turn after turn at 0 ms", async () => {
    let turns = 0;
    let begun = 0;
    function Probe() {
      turns += 1;
      useQuietRetries({
        waiting: true,
        since: 0,
        wait: "probe",
        tryNow: () => {
          begun += 1;
          return new Promise<void>(() => undefined);
        },
      });
      return null;
    }
    await renderRouter({ index: Probe }, { initialUrl: "/" });
    await settle(RETRY_GAPS_MS[0] + 10);
    expect(begun).toBe(1);
    const then = turns;
    for (let s = 0; s < 30; s++) await settle(1_000);
    // Still the one try, on its way; the hook not drawn again (it was, at every turn).
    expect(begun).toBe(1);
    expect(turns - then).toBeLessThanOrEqual(1);
  });
});

// 1.5.1 (lane parish): the same on a phone, an iPad and the Android tablet of finding A5.
describe("1.5.1, lane parish: phones, iPad and the Android tablet", () => {
  const DEVICES = [
    { os: "ios" as const, width: 390, height: 844 },
    { os: "ios" as const, width: 1024, height: 1366 },
    { os: "android" as const, width: 411, height: 914 },
    { os: "android" as const, width: 1280, height: 800 },
  ];
  const loading = () => screen.queryByTestId("parish-web-loading", { includeHiddenElements: true });
  /** As siteFails, with the web view out of reach as it is on Android until its page is drawn. */
  async function failsTwice() {
    const error = { url: SITE, domain: "NSURLErrorDomain", code: -1004 };
    const view = () => screen.getByTestId("parish-webview", { includeHiddenElements: true });
    await act(async () => view().props.onError({ nativeEvent: error }));
    await act(async () => view().props.onError({ nativeEvent: error }));
    await settle();
  }

  it.each(DEVICES)(
    "%o: 'Loading' stands in the hanging site's place until the card comes; a prayer said aloud, the card is named only as it ends",
    async (device) => {
      await onDevice(device, async () => {
        await openMine();
        await act(async () => usePlayer.setState({ state: "playing" }));
        try {
          await settle(9000);
          quiet();
          expect(loading()).toHaveTextContent("Loading");
          const heading = screen.getByTestId("parish-web-heading");
          await failsTwice();
          await settle(5000);
          // Round 2 (F1): the card is drawn over the site's screen, which stays under it as it
          // was: the heading the reader stood on is the very same, in reach (TalkBack keeps its
          // place, and says nothing).
          expect(screen.getByTestId("parish-waiting")).toBeTruthy();
          expect(screen.getByTestId("parish-web-heading")).toBe(heading);
          expect(underCard()).toBeTruthy();
          expect(heardAll()).toEqual([]);
          await act(async () => usePlayer.setState({ state: "finished" }));
          await settle(2000);
          expect(heardAll()).toEqual([`focus:${CARD_HEADING}`, `said:${NOT_ANSWERING}`]);
          // Named, the card stands alone: the site's screen under it, "Loading" with it, has gone.
          expect(underCard()).toBeNull();
          expect(loading()).toBeNull();
        } finally {
          await act(async () => usePlayer.setState({ state: "idle" }));
        }
      });
    },
  );
});

// 1.5.1 round 2 (iOS device finding 1): the hold lasts over a long prayer, whatever the quiet
// tries do meanwhile, and is let go however the prayer ends.
describe("1.5.1 round 2, lane parish: a long prayer, and every way it ends", () => {
  /** The card comes by itself (the tab opened 9 s before) while the Litany is prayed aloud. */
  async function heldOverPrayer() {
    await openMine();
    await act(async () => usePlayer.setState({ state: "playing" }));
    await settle(9000);
    quiet();
    await siteFails();
  }

  it("the quiet tries wait while the site's screen is under the card; the prayer ending by itself names the card, then its words, and the tries go on", async () => {
    try {
      await heldOverPrayer();
      const before = tries();
      // About 95 s of prayer: tries were due at 5 s, 20 s and 80 s.
      await settle(95_000);
      expect([tries(), heardAll()]).toEqual([before, []]);
      expect(underCard()).toBeTruthy();
      await act(async () => usePlayer.setState({ state: "finished" }));
      await settle(2000);
      expect(heardAll()).toEqual([`focus:${CARD_HEADING}`, `said:${NOT_ANSWERING}`]);
      expect(underCard()).toBeNull();
      // The try that waited is made now (the card stays: the site still fails, nothing is said).
      await settle(1000);
      expect(tries()).toBeGreaterThan(before);
      expect(said()).toEqual([NOT_ANSWERING]);
    } finally {
      await act(async () => usePlayer.setState({ state: "idle" }));
    }
  });

  it.each(["paused", "stopped"] as const)(
    "the card is named, then its words, as the prayer is %s",
    async (end) => {
      try {
        await heldOverPrayer();
        await settle(8000);
        expect(heardAll()).toEqual([]);
        await act(async () => usePlayer.setState({ state: end }));
        await settle(2000);
        expect(heardAll()).toEqual([`focus:${CARD_HEADING}`, `said:${NOT_ANSWERING}`]);
      } finally {
        await act(async () => usePlayer.setState({ state: "idle" }));
      }
    },
  );
});

// 1.5.1 round 4 (Android device, re-check of 511b9a17): after Try again on the held card, over a
// prayer, the site came back and "… loaded" was said 9 s after the press, over the prayer. A page
// that ends NAMED_BY_ITSELF_MS or more after the member's last act came by itself: its words wait
// for the prayer to pause or end, then are said once, the page still in front. Sooner: as now.
describe("1.5.1 round 4, lane parish: the site that comes back after Try again, over a prayer", () => {
  const LOADED = "Blessed Trinity loaded";
  async function triedAgainOverAPrayer() {
    await openMine();
    await act(async () => usePlayer.setState({ state: "playing" }));
    await settle(9000);
    quiet();
    await siteFails();
    expect(underCard()).toBeTruthy();
    await press("parish-retry");
    await settle(300);
    expect(webview().props.source).toEqual({ uri: SITE });
    quiet();
  }
  const loadEnds = () =>
    act(async () =>
      webview().props.onLoadEnd({ nativeEvent: { url: SITE, title: "Blessed Trinity" } }),
    );

  it.each(["finished", "paused"] as const)(
    "its page ends 9 s after Try again: '… loaded' waits for the prayer, then is said once as it is %s",
    async (end) => {
      try {
        await triedAgainOverAPrayer();
        await settle(8_700);
        await loadEnds();
        await settle(5000);
        expect(said()).toEqual([]);
        await act(async () => usePlayer.setState({ state: end }));
        await settle(2000);
        expect(said()).toEqual([LOADED]);
        await settle(15_000);
        expect(said()).toEqual([LOADED]);
      } finally {
        await act(async () => usePlayer.setState({ state: "idle" }));
      }
    },
  );

  it("its page ends 3 s after Try again: '… loaded' is said as now (it answers the member)", async () => {
    try {
      await triedAgainOverAPrayer();
      await settle(2_700);
      await loadEnds();
      await settle(1000);
      expect(said()).toEqual([LOADED]);
      await act(async () => usePlayer.setState({ state: "finished" }));
      await settle(3000);
      expect(said()).toEqual([LOADED]);
    } finally {
      await act(async () => usePlayer.setState({ state: "idle" }));
    }
  });

  it("its page ends 9 s after Try again and the member leaves the tab before the prayer ends: never said", async () => {
    try {
      await triedAgainOverAPrayer();
      await settle(8_700);
      await loadEnds();
      await settle(1000);
      await fireEvent.press(screen.getByRole("tab", { name: "Explore" }));
      await settle(1000);
      await act(async () => usePlayer.setState({ state: "finished" }));
      await settle(3000);
      expect(said()).not.toContain(LOADED);
    } finally {
      await act(async () => usePlayer.setState({ state: "idle" }));
    }
  });
});
