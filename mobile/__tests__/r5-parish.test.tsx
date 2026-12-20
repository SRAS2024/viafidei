/**
 * 1.5 round 5, lane parish.
 *
 * pixel-r2 F-errorpage: when the parish's site failed, My Parish showed Chromium's own error page
 * ("Webpage not available", the Android robot, "net::ERR_TIMED_OUT", in English) for about 6 s
 * on a time-out and about 0.17 s on an immediate failure, until the card came: the library's
 * `preventDefault` only stops its own error view, and Android's web view draws its own page
 * whatever it is told. Now the web view is covered (out of sight, out of reach, untouchable) while
 * what it draws may be such a page: on Android until its first page is known to be drawn, and on
 * both platforms from a failure until another start or the card. The whole flow, with the card and
 * what is said: parish-recovery.test.tsx ("round 5").
 *
 * tablet F8: a source whose title is its site's own name drew that name twice ("aciprensa.com",
 * then the link "aciprensa.com"). It is drawn once, as the link; the screen reader says what it
 * said.
 */
import { act, cleanup, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { ApiSource } from "@/api/types";
import { forgetTheVoice } from "@/a11y/voice";
import { SourceEntry, sourceLabel, titledByItsSite } from "@/components/Sources";
import { ParishWebView, type CantShow } from "@/parish/ParishWebView";
import { FIRST_LOAD_TIMEOUT_MS } from "@/parish/web/config";
import { siteScope } from "@/parish/web/policy";
import { ThemeProvider } from "@/theme";

jest.mock("expo-router", () => ({
  useFocusEffect: jest.fn(),
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn() }),
}));

const SITE = "https://btccjax.org/";
let cantShow: jest.Mock<void, [CantShow]>;
let shown: jest.Mock<void, []>;

const site = () => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 411, height: 914 },
      insets: { top: 24, left: 0, right: 0, bottom: 0 },
    }}
  >
    <ThemeProvider>
      <ParishWebView
        parishName="Blessed Trinity Catholic Church"
        startUrl={SITE}
        scope={siteScope(SITE)!}
        onCantShow={cantShow}
        onShown={shown}
      />
    </ThemeProvider>
  </SafeAreaProvider>
);

/** The web view as it is drawn (out of reach or not). */
const web = () => screen.getByTestId("parish-webview", { includeHiddenElements: true });
/** How what the web view draws stands: seen or not, reached by a screen reader or a touch. */
const stands = () => {
  const p = screen.getByTestId("parish-webview-cover", { includeHiddenElements: true }).props;
  return {
    opacity: (StyleSheet.flatten(p.style).opacity ?? 1) as number,
    reach: p.importantForAccessibility as string | undefined,
    hidden: Boolean(p.accessibilityElementsHidden),
    touch: p.pointerEvents as string,
  };
};
const COVERED = { opacity: 0, reach: "no-hide-descendants", hidden: true, touch: "none" };
const OPEN = { opacity: 1, reach: undefined, hidden: false, touch: "auto" };

const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
/** The page guard's own word (it carries this web view's nonce), from the parish's site. */
const guardSays = (data: Record<string, unknown>) =>
  act(async () => {
    const guard = web().props.injectedJavaScriptBeforeContentLoaded as string;
    const n = /"nonce":"([a-z0-9]+)"/.exec(guard)?.[1];
    web().props.onMessage({ nativeEvent: { url: SITE, data: JSON.stringify({ ...data, n }) } });
  });
const loadEnds = (url = SITE) =>
  act(async () => web().props.onLoadEnd({ nativeEvent: { url, title: "Blessed Trinity" } }));
/** Android's way: the failed load's end first, then its error. */
const androidFails = (description: string, code = -6, url = SITE) =>
  act(async () => {
    web().props.onLoadEnd({ nativeEvent: { url, title: "" } });
    web().props.onError({ nativeEvent: { url, code, description } });
  });
const iosFails = (code = -1001) =>
  act(async () =>
    web().props.onError({ nativeEvent: { url: SITE, code, domain: "NSURLErrorDomain" } }),
  );
const setOS = (os: string) =>
  Object.defineProperty(Platform, "OS", { value: os, configurable: true });

let os: string;
beforeEach(() => {
  jest.useFakeTimers();
  forgetTheVoice();
  cantShow = jest.fn();
  shown = jest.fn();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  os = Platform.OS;
});
afterEach(async () => {
  await cleanup();
  setOS(os);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("the browser's own error page is never seen or reached (pixel-r2 F-errorpage)", () => {
  it("Android: covered as it comes, while its page comes, until its page is drawn (the guard's word); then open for good", async () => {
    setOS("android");
    await render(site());
    expect(stands()).toEqual(COVERED);
    await act(async () => web().props.onLoadProgress({ nativeEvent: { progress: 0.4 } }));
    await wait(2_000);
    expect(stands()).toEqual(COVERED);
    await guardSays({ shown: 1 });
    expect(stands()).toEqual(OPEN);
    expect(shown).toHaveBeenCalledTimes(1);
    // A later page's load is the site's own: nothing covers it again.
    await act(async () => web().props.onLoadStart({ nativeEvent: { url: `${SITE}mass` } }));
    await loadEnds(`${SITE}mass`);
    await wait(1_000);
    expect(stands()).toEqual(OPEN);
    expect(cantShow).not.toHaveBeenCalled();
  });

  it("Android: with no word from the guard, open once its load has ended with no error after it", async () => {
    setOS("android");
    await render(site());
    await loadEnds();
    await wait(250);
    expect(stands()).toEqual(COVERED);
    await wait(100);
    expect(stands()).toEqual(OPEN);
  });

  it.each([
    ["at once (the proxy refused it)", "net::ERR_TUNNEL_CONNECTION_FAILED", 0],
    ["after a while, its page begun (a time-out)", "net::ERR_TIMED_OUT", 15_000],
  ])(
    "Android, a first page that fails %s: never open, through the second try, to the card",
    async (_, description, after) => {
      setOS("android");
      await render(site());
      const first = web().props.handle;
      if (after) {
        await act(async () => web().props.onLoadProgress({ nativeEvent: { progress: 0.3 } }));
        await wait(after);
      }
      await androidFails(description);
      expect(stands()).toEqual(COVERED);
      // Tried once more by itself: a new web view, covered too.
      await wait(1);
      expect(web().props.handle).not.toBe(first);
      expect(stands()).toEqual(COVERED);
      for (let t = 0; t < 10; t++) {
        await wait(50);
        expect(stands()).toEqual(COVERED);
      }
      await androidFails(description);
      expect(stands()).toEqual(COVERED);
      expect(cantShow).toHaveBeenCalledTimes(1);
      expect(cantShow.mock.calls[0]![0]).toMatchObject({ kind: "unreachable", answered: false });
      // Its error page says nothing of itself either: it is no page of the site.
      await wait(1_000);
      expect(stands()).toEqual(COVERED);
      expect(shown).not.toHaveBeenCalled();
    },
  );

  it("iOS: open as it comes (WKWebView draws no error page); the second try a new start, open; covered for good when that fails too", async () => {
    setOS("ios");
    await render(site());
    expect(stands()).toEqual(OPEN);
    const first = web().props.handle;
    await iosFails();
    expect(web().props.handle).not.toBe(first);
    expect(stands()).toEqual(OPEN);
    await iosFails();
    expect(stands()).toEqual(COVERED);
    expect(cantShow).toHaveBeenCalledTimes(1);
    await wait(5_000);
    expect(stands()).toEqual(COVERED);
  });

  it.each(["ios", "android"] as const)(
    "%s: a server's error page (HTTP 5xx) for the first page: its own word that it is drawn, and its load's end, count for nothing; covered for good when the second try gets one too",
    async (system) => {
      setOS(system);
      await render(site());
      /** The 5xx, then what its page says of itself as it is drawn, on the same web view. */
      const serverPage = (statusCode: number) =>
        act(async () => {
          const w = web();
          const guard = w.props.injectedJavaScriptBeforeContentLoaded as string;
          const n = /"nonce":"([a-z0-9]+)"/.exec(guard)?.[1];
          w.props.onHttpError({ nativeEvent: { url: SITE, statusCode } });
          w.props.onMessage({
            nativeEvent: { url: SITE, data: JSON.stringify({ shown: 1, n }) },
          });
          w.props.onLoadEnd({ nativeEvent: { url: SITE, title: "503 Service Unavailable" } });
        });
      await serverPage(503);
      await wait(400);
      expect(shown).not.toHaveBeenCalled();
      expect(cantShow).not.toHaveBeenCalled();
      // The second try is a new start: on Android covered until its page is drawn.
      expect(stands()).toEqual(system === "android" ? COVERED : OPEN);
      await serverPage(502);
      await wait(400);
      expect(stands()).toEqual(COVERED);
      expect(cantShow).toHaveBeenCalledTimes(1);
      expect(cantShow.mock.calls[0]![0]).toMatchObject({ kind: "unreachable", answered: true });
      expect(shown).not.toHaveBeenCalled();
    },
  );

  it("both: nothing from the site in a minute (W) covers it as well, at once", async () => {
    for (const system of ["ios", "android"]) {
      setOS(system);
      cantShow.mockClear();
      await render(site());
      await wait(FIRST_LOAD_TIMEOUT_MS - 10);
      expect(cantShow).not.toHaveBeenCalled();
      await wait(20);
      expect(cantShow).toHaveBeenCalledTimes(1);
      expect(stands()).toEqual(COVERED);
      await cleanup();
    }
  });

  it("Android: a later page of a site that showed fails (Chromium would draw its page in the site's place): covered at once, and the card is asked for, once", async () => {
    setOS("android");
    await render(site());
    await guardSays({ shown: 1 });
    await loadEnds();
    await wait(1_000);
    expect(stands()).toEqual(OPEN);
    await act(async () => web().props.onLoadStart({ nativeEvent: { url: `${SITE}events` } }));
    await androidFails("net::ERR_TIMED_OUT", -8, `${SITE}events`);
    expect(stands()).toEqual(COVERED);
    expect(cantShow).toHaveBeenCalledTimes(1);
    expect(cantShow.mock.calls[0]![0]).toMatchObject({
      kind: "unreachable",
      answered: false,
      notConnected: false,
    });
    expect(cantShow.mock.calls[0]![0].why).toContain("net::ERR_TIMED_OUT");
    await androidFails("net::ERR_TIMED_OUT", -8, `${SITE}events`);
    expect(cantShow).toHaveBeenCalledTimes(1);
  });

  it("Android: offline on a later page: covered, and the card says the phone has no connection", async () => {
    setOS("android");
    await render(site());
    await guardSays({ shown: 1 });
    await act(async () =>
      web().props.onError({
        nativeEvent: { url: SITE, code: -2, description: "net::ERR_INTERNET_DISCONNECTED" },
      }),
    );
    expect(stands()).toEqual(COVERED);
    expect(cantShow.mock.calls[0]![0]).toMatchObject({ kind: "unreachable", notConnected: true });
  });

  it("a load stopped on purpose (Android's ERR_ABORTED: no page is drawn), and iOS's later failures (WKWebView keeps the page it was on): the site stays as it is", async () => {
    setOS("android");
    await render(site());
    await guardSays({ shown: 1 });
    await androidFails("net::ERR_ABORTED", -3, `${SITE}elsewhere`);
    await wait(500);
    expect(stands()).toEqual(OPEN);
    expect(cantShow).not.toHaveBeenCalled();
    await cleanup();
    setOS("ios");
    await render(site());
    await guardSays({ shown: 1 });
    await iosFails();
    await wait(500);
    expect(stands()).toEqual(OPEN);
    expect(cantShow).not.toHaveBeenCalled();
  });
});

describe("a source whose title is its site's own name (tablet F8)", () => {
  const source = (title: string, url: string): ApiSource =>
    ({
      key: "s",
      title,
      url,
      titleLang: null,
      author: null,
      edition: null,
      publisher: null,
      year: null,
      note: null,
      credit: null,
      licence: { key: "facts", label: "Facts and references only", url: null },
    }) as ApiSource;
  /** Everything drawn inside the source's own stop, as text. */
  const texts = () =>
    screen
      .getAllByText(/./, { includeHiddenElements: true })
      .map((t) => t.props.children as string);

  it("is drawn once, as the link (underlined, the link's colour); the screen reader says it once, as before", async () => {
    const aci = source("aciprensa.com", "https://www.aciprensa.com/");
    await render(<SourceEntry source={aci} />);
    expect(texts().filter((t) => t === "aciprensa.com")).toHaveLength(1);
    const title = screen.getByText("aciprensa.com");
    expect(StyleSheet.flatten(title.props.style).textDecorationLine).toBe("underline");
    const stop = screen.getByRole("link", { name: "aciprensa.com" });
    expect(stop.props.accessibilityLabel).toBe(sourceLabel(aci));
    expect(stop.props.accessibilityLabel).toBe("aciprensa.com");
  });

  it("which titles are their site's own name: as the screen reader's words leave the site out (any case, with or without www)", () => {
    expect(titledByItsSite(source("aciprensa.com", "https://www.aciprensa.com/"))).toBe(true);
    expect(titledByItsSite(source(" Andina.pe ", "https://andina.pe/noticias"))).toBe(true);
    expect(titledByItsSite(source("ACI Prensa", "https://www.aciprensa.com/"))).toBe(false);
    expect(titledByItsSite(source("vatican.va", "https://www.vatican.va.example/"))).toBe(false);
  });

  it("another title keeps its site under it, as the link (the control)", async () => {
    const api = source("Liturgical Calendar API", "https://litcal.johnromanodorazio.com/");
    await render(<SourceEntry source={api} />);
    expect(texts()).toEqual(
      expect.arrayContaining(["Liturgical Calendar API", "litcal.johnromanodorazio.com"]),
    );
    const title = screen.getByText("Liturgical Calendar API");
    expect(StyleSheet.flatten(title.props.style)?.textDecorationLine).not.toBe("underline");
    expect(screen.getByRole("link").props.accessibilityLabel).toBe(
      "Liturgical Calendar API. litcal.johnromanodorazio.com",
    );
  });
});
