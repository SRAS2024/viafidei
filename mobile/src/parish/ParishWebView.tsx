import Constants from "expo-constants";
import { useFocusEffect, useIsFocused } from "expo-router";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Platform,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
  View,
  type AccessibilityActionEvent,
} from "react-native";
import WebView from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type {
  ShouldStartLoadRequest,
  WebViewMessageEvent,
  WebViewNavigation,
} from "react-native-webview/lib/WebViewTypes";

import { announce, useReduceMotion, useScreenReaderOn, type ViewRef } from "@/a11y";
import { Text } from "@/components/Text";
import { namesSoFar, useNamedSince } from "@/a11y/voice";
import { whenHeard } from "@/a11y/heard";
import { NAMED_BY_ITSELF_MS, PRAYER_WORD_MS } from "@/a11y/naming";
import { afterPrayer, prayerSoundingNow } from "@/a11y/prayerQuiet";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { restoreStatusBar } from "@/shell/statusBar";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { useOpenOutside } from "./openOutside";
import { FIRST_LOAD_MAX_MS, FIRST_LOAD_TIMEOUT_MS } from "./web/config";
import {
  buildGuardJs,
  DIALOGS_BACK_JS,
  guardNonce,
  QUIET_DIALOGS_JS,
  readGuardMessage,
} from "./web/guard";
import { notConnectedError } from "./web/probe";
import {
  decide,
  hostInScope,
  openableOutside,
  userInitiated,
  widenScopes,
  type DecideContext,
  type Decision,
  type LoadRequest,
  type Scope,
} from "./web/policy";
import { displayHost, parseUrl } from "./web/url";

type WebRef = ComponentRef<typeof WebView>;

/** A download the person started may answer later than a tap's second (a slow server). */
const DOWNLOAD_AFTER_TAP_MS = 30_000;
/** A page's announcement waits this long (Android reports a failed load's end before its error). */
const LOADED_SAY_DELAY_MS = 300;
/** Android's pull to reload: the circle turns until the page has loaded, at most this long. */
const PULL_SPIN_MAX_MS = 10_000;
/**
 * Android: the site is out of TalkBack's reach, as it comes on screen, until the page has been
 * named, and never longer than this (the page is named HEADING_FOCUS_MS after it appears, or
 * NAMED_AT_ONCE_MS after it when Set as my parish brought it).
 */
export const OUT_OF_REACH_MAX_MS = 1500;
/** "ViaFidei/1.1.0" in the web view's user agent: this build's own version. */
export const USER_AGENT_NAME = `ViaFidei/${Constants.expoConfig?.version ?? "1"}`;
/**
 * No data detectors (iOS). Always an array, the native prop's own type: only the iOS wrapper
 * turns a string into one, and on Android the string reached the native props parser, which
 * crashed the app as the web view was created. One shared array, so it never "changes".
 */
const NO_DATA_DETECTORS: ["none"] = ["none"];

/** Out of sight (a quiet try), nothing opens outside the app: nobody asked for it. */
const NOTHING = (): void => undefined;

/** The site out of sight and out of reach (1.5 round 5): its web view keeps loading meanwhile. */
const COVERED = { flex: 1, opacity: 0 } as const;
const UNCOVERED = { flex: 1 } as const;

/** Android: a load stopped on purpose (a stop, a redirect taken elsewhere), which draws no page. */
const ABORTED = "net::ERR_ABORTED";

/**
 * Where a refused load went, for the device's log and Support: its host (or its kind, about: or
 * data:), never the whole address (1.5 review, PARISH-6).
 */
function whereTo(url: string): string {
  const u = parseUrl(url);
  return u?.hostname || u?.protocol || "?";
}

/** Pure: an address without its fragment (a download's address has none). */
function withoutHash(url: string): string {
  const at = url.indexOf("#");
  return at === -1 ? url : url.slice(0, at);
}

/** Pure: a web view error that is no failure (a load replaced by another, iOS's -999). */
function cancelled(e: { code?: unknown; domain?: unknown }): boolean {
  return (
    (e.code === -999 && e.domain !== "WebKitErrorDomain") ||
    (e.domain === "WebKitErrorDomain" && (e.code === 101 || e.code === 102))
  );
}

/** The app is on screen (a load's clock stops while it is in the background). */
function useAppInFront(): boolean {
  const [front, setFront] = useState(() => AppState.currentState !== "background");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setFront(s !== "background"));
    return () => sub.remove();
  }, []);
  return front;
}

/** What the heading offers in place of 1.1's toolbar. */
type WebAction = "back" | "forward" | "stop" | "reload" | "open" | "manage";

/**
 * Why the first page cannot be shown (1.5): `blocked` by the app's own rules (it went to a site
 * that is never shown here, or back to http), or `unreachable`: the site did not answer (an
 * error, an HTTP 5xx, nothing at all in a minute). `notConnected`: the error said that the phone
 * has no connection. `why` says it in a few words, for the device's log and Support.
 */
export type CantShow = {
  kind: "blocked" | "unreachable";
  why: string;
  /** The site itself answered (an HTTP 5xx, a redirect): the phone was online. */
  answered: boolean;
  notConnected: boolean;
  /**
   * 1.5 round 5 repair: not the first page but a later one of a site that showed (Android: a
   * link, a reload), which the member asked for then (Date.now() of its start). Its card is what
   * that move brought, and says why, as Try again's answer does.
   */
  later?: number;
};

/**
 * The parish's own website inside the Parish tab (DESIGN-1.1 §6.3), locked to that site by
 * src/parish/web: every load is decided by policy.ts, the page guard (guard.ts) stops what a
 * script tries, a post-check stops what slips past (Android's 250 ms answer), and anything
 * outside the site opens outside the app, only when a person started it.
 *
 * 1.2 (owner): literally just the website, edge to edge under the screen's slim bar (the back
 * arrow and the parish's name): no host line, no toolbar. Moving within the site is the site's
 * own links, the iOS edge swipes (back and forward) and Android's Back (the site's history
 * first); pull down to reload (iOS: the web view's own; Android: the app's, only while the
 * guard says the site is at its very top, so it never takes a drag that scrolls the page).
 * For the screen reader the parish's name is the page's heading (drawn in the bar; here a
 * one-point strip above the site, so the cursor lands on the name first), and it carries the
 * old toolbar as actions: Previous page, Next page, Reload or Stop loading, Open in browser,
 * and Change or remove parish. VoiceOver's escape inside the site goes back a page, and with
 * none to go back to does what the back arrow does. The web view carries no label of its
 * own, so VoiceOver and TalkBack enter the site's own headings and links.
 *
 * 1.5 review (PARISH-1): `trial` is a quiet try's load of the site out of sight (the Parish tab
 * draws its screen where nobody sees or reaches it, app/(tabs)/(parish)/parish.tsx): the same web
 * view and rules, to learn whether its first page is there. Meanwhile it says nothing, opens
 * nothing outside and leaves Back alone. Once its page is there this same web view comes on
 * screen (`trial` false), with the page it has: nothing is loaded again, and the page is said
 * then, once. 1.5 polish: meanwhile the site's own dialogs (alert, confirm, prompt) are answered
 * by nobody (guard.ts QUIET_DIALOGS_JS), so none comes over the card; on screen they are the
 * page's own again, and the pages it loads from then on are not quieted at all.
 */
export function ParishWebView({
  parishName,
  startUrl: givenStart,
  scope,
  onCantShow,
  onShown,
  html,
  headingRef,
  onManage,
  trial = false,
  actedAt,
}: {
  parishName: string;
  /**
   * The site's https address. Taken when the web view is made: a page that showed is never
   * loaded again because the parish's details came again (with the address written another way).
   */
  startUrl: string;
  scope: Scope;
  /**
   * The first page cannot be shown: why. Android, 1.5 round 5: also a later page that failed
   * (Chromium draws its own error page in the site's place; the site is covered meanwhile).
   */
  onCantShow: (why: CantShow) => void;
  /** The first page is on screen (drawn or loaded): once. */
  onShown?: () => void;
  /** Development only (the lock-down fixture): a page given as HTML, at `startUrl`. */
  html?: string;
  /** The screen's heading (the parish's name), focused when the screen opens. */
  headingRef?: RefObject<ViewRef | null>;
  /** What the back arrow does (the "change or remove" question): an action, and the last escape. */
  onManage?: () => void;
  /**
   * A quiet try's load out of sight: nothing said, nothing opened (1.5 review). False again, it is
   * on screen with the page it has.
   */
  trial?: boolean;
  /**
   * 1.5.1 round 4: when the member last did something on this tab (opened it, Try again, …), for
   * a page that ends over a prayer (see `sayLoaded`). What they do in the page counts as well.
   */
  actedAt?: { readonly current: number };
}) {
  const t = useT();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const platform: "ios" | "android" = Platform.OS === "android" ? "android" : "ios";
  // iOS: the tab bar floats over the tab's page (the tab's safe area reaches its top). The site
  // ends there, as it does above Android's bar, so its own fixed bottom bar stays in view.
  const safe = useSafeAreaInsets();
  const bottom = platformBottom(platform, safe.bottom);
  const [startUrl] = useState(givenStart);
  const web = useRef<WebRef>(null);
  const openOutsideApp = useOpenOutside();
  const openOutside = trial ? NOTHING : openOutsideApp;
  const scopes = useRef<Scope[]>([scope]);
  const loadedOnce = useRef(false);
  /**
   * The first page is on screen: the guard said its document was read, though its pictures or
   * a livestream may still be loading.
   */
  const shown = useRef(false);
  /** The last load end's own event (Android's navigation state that follows it says loading). */
  const finished = useRef<object | null>(null);
  const focused = useIsFocused();
  const inFront = useAppInFront();
  const lastGestureAt = useRef(0);
  // 1.5.1 round 4: the member's own acts here (the heading's actions, pull to reload), and the
  // "{title} loaded" that waits for a prayer, with the page it is for still in front.
  const actedHere = useRef(0);
  const heldLoaded = useRef<(() => void) | null>(null);
  const frontNow = useRef(false);
  useEffect(() => {
    frontNow.current = focused && inFront && !trial;
  }, [focused, inFront, trial]);
  /** The load a person started (a tapped link) and the redirects it went through. */
  const tapped = useRef<{ urls: string[]; at: number } | null>(null);
  const upgraded = useRef(new Set<string>());
  const announced = useRef<string | null>(null);
  /** The page that loaded while out of sight: said once it is on screen. */
  const endedAway = useRef<{ url: string; title: string } | null>(null);
  /** It began as a quiet try's, its pages' dialogs quieted while out of sight (1.5 polish). */
  const quieted = useRef(trial);
  const sayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The last load that ended (Android reports a failed load's end first, then its error). */
  const ended = useRef<{ url: string; at: number; loadedBefore: boolean } | null>(null);
  const stopped = useRef<{ url: string; at: number } | null>(null);
  /** The last page asked for (its load's start), and when (round 5 repair: a later page's card). */
  const started = useRef<{ url: string; at: number } | null>(null);
  const failed = useRef(false);
  /** The first page failed once and was tried again (a second failure is "can't show"). */
  const retried = useRef(false);
  /** onShown has been told. */
  const toldShown = useRef(false);
  /**
   * 1.5 round 5 (pixel-r2 F-errorpage): the first page is known to be drawn (the guard's word,
   * or its load end with no error after it). Until then, on Android, the web view is covered:
   * what it draws may be Chromium's own error page ("Webpage not available", in English), which
   * it draws by itself for a load that fails, whatever the library is told.
   */
  const [drawn, setDrawn] = useState(false);
  /**
   * This start's page failed (an error; an HTTP 5xx before the site was there): what the web
   * view draws for it now is no page of the site (the browser's error page, a server's own), so
   * it is covered and out of reach, on both platforms, until another start or the card. A ref
   * too: that page's own word that it is drawn, or its load's end, counts for nothing.
   */
  const [erredStart, setErredStart] = useState<number | null>(null);
  const erredNow = useRef(false);
  const shownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [nonce] = useState(() => guardNonce());
  const [remountKey, setRemountKey] = useState(0);
  /** What this start's web view draws is not the site (it failed): covered from now (round 5). */
  const markErred = () => {
    erredNow.current = true;
    setErredStart(remountKey);
  };
  const [guard, setGuard] = useState(() => buildGuardJs([scope], platform, nonce));
  const [page, setPage] = useState({
    url: startUrl,
    canGoBack: false,
    canGoForward: false,
    loading: true,
  });
  const [progress, setProgress] = useState(0);
  const outOfReach = useOutOfReachUntilNamed(trial);
  // Drawn transparent while out of reach only for a screen reader (the box, below): nothing of
  // the site is kept from sight otherwise.
  const readerOn = useScreenReaderOn();
  /** Android: the guard says the site is at its very top, so it may be pulled to reload. */
  const [pullable, setPullable] = useState(false);
  /** Android: a reload a person pulled for (the circle turns until the page has loaded). */
  const [pulled, setPulled] = useState(false);
  const pullTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * The first page is settled once it has loaded or is on screen: from then on nothing
   * replaces the site with "can't show", and no load widens the site it keeps to.
   */
  const settled = () => loadedOnce.current || shown.current;

  /**
   * The first page cannot be shown. `why` names the rule or the failure, in the device's log, for
   * a site that will not show.
   */
  const cantShow = (kind: CantShow["kind"], why: string, how: Partial<CantShow> = {}) => {
    if (failed.current) return;
    failed.current = true;
    // Whatever stands in the web view now is not the site: covered until the card comes (round 5).
    markErred();
    console.warn(
      `[parish-web] ${trial ? "quiet try: " : ""}can't show ${startUrl} (${kind}): ${why}`,
    );
    onCantShow({ kind, why, answered: kind === "blocked", notConnected: false, ...how });
  };
  /** Refused by the app's own rules. */
  const refuse = (why: string) => cantShow("blocked", why);

  /** The first page is on screen: the site is known to show here. */
  const nowShown = () => {
    if (toldShown.current || failed.current) return;
    toldShown.current = true;
    setDrawn(true);
    onShown?.();
  };

  /** The first page failed: tried once more from the start, then "can't show". */
  const firstLoadFailed = (why: string, how: Pick<CantShow, "answered" | "notConnected">) => {
    if (failed.current || settled()) return;
    if (retried.current) {
      cantShow("unreachable", why, how);
      return;
    }
    retried.current = true;
    console.warn(`[parish-web] trying ${startUrl} again: ${why}`);
    setRemountKey((k) => k + 1);
  };

  /** How long this start's first page has been waited for with the tab shown and the app in front. */
  const waitedMs = useRef(0);
  // Each new start (a retry) waits for its own first page, with all its time.
  useEffect(() => {
    shown.current = false;
    waitedMs.current = 0;
    // The web view that failed has gone with its page (and its late events with it).
    erredNow.current = false;
  }, [remountKey]);
  // A first page from which nothing has come in a minute on screen is not answering (W). The
  // clock starts again each time the tab is shown or the app comes back (a hidden web view may
  // hold its load), and each time more of the page comes (its progress is life: 1.5 review,
  // owner); a page drawn or loaded stops it for good. A page that keeps coming without ever being
  // there is not waited for past FIRST_LOAD_MAX_MS in all (1.5 review: a blank page is never left
  // on screen for as long as it trickles).
  useEffect(() => {
    if (!focused || !inFront || settled() || failed.current) return undefined;
    const from = Date.now();
    const left = Math.max(0, FIRST_LOAD_MAX_MS - waitedMs.current);
    const id = setTimeout(
      () => {
        if (settled()) return;
        cantShow(
          "unreachable",
          left > FIRST_LOAD_TIMEOUT_MS
            ? `nothing from the site in ${FIRST_LOAD_TIMEOUT_MS / 1000} s`
            : `its first page not there in ${FIRST_LOAD_MAX_MS / 60_000} min`,
        );
      },
      Math.min(FIRST_LOAD_TIMEOUT_MS, left),
    );
    return () => {
      clearTimeout(id);
      waitedMs.current += Date.now() - from;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remountKey, focused, inFront, progress]);
  useEffect(
    () => () => {
      if (sayTimer.current) clearTimeout(sayTimer.current);
      if (pullTimer.current) clearTimeout(pullTimer.current);
      if (shownTimer.current) clearTimeout(shownTimer.current);
      heldLoaded.current?.();
    },
    [],
  );

  /** The pulled reload has its page (or failed, or took too long): the circle goes. */
  const endPull = () => {
    if (pullTimer.current) clearTimeout(pullTimer.current);
    pullTimer.current = null;
    setPulled(false);
  };
  const pullToReload = () => {
    actedHere.current = Date.now();
    haptics.light();
    setPulled(true);
    if (pullTimer.current) clearTimeout(pullTimer.current);
    pullTimer.current = setTimeout(endPull, PULL_SPIN_MAX_MS);
    web.current?.reload();
  };

  // A video the site showed on the full screen may have hidden or recoloured the iPhone's status
  // bar: it is right again when the tab is left, and at the next touch of the site (onMessage).
  useFocusEffect(useCallback(() => restoreStatusBar, []));

  // Android's Back steps back through the site while the Parish tab is shown and the site
  // has a page to go back to; with none, Back does what it does everywhere else.
  const canGoBack = page.canGoBack;
  useFocusEffect(
    useCallback(() => {
      if (trial || Platform.OS !== "android" || !canGoBack) return undefined;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        web.current?.goBack();
        return true;
      });
      return () => sub.remove();
    }, [canGoBack, trial]),
  );

  const ctx = (): DecideContext => ({
    now: Date.now(),
    lastGestureAt: lastGestureAt.current,
    loadedOnce: settled(),
    platform,
  });

  const loadInPlace = (url: string) =>
    web.current?.injectJavaScript(`window.location.assign(${JSON.stringify(url)});true;`);

  /** A start redirect to another site: widened (the guard learns it too), or "can't show". */
  const widen = (url: string): boolean => {
    const next = widenScopes(scopes.current, url);
    if (!next) {
      refuse(`a start redirect to ${parseUrl(url)?.hostname ?? "?"} stays outside`);
      return false;
    }
    scopes.current = next;
    const js = buildGuardJs(next, platform, nonce);
    setGuard(js);
    web.current?.injectJavaScript(js);
    return true;
  };

  /** A page the person started, and every redirect of it until it ends (downloads follow it). */
  const noteLoad = (req: LoadRequest) => {
    if (req.isTopFrame === false) return;
    const now = Date.now();
    if (userInitiated(req, ctx())) {
      tapped.current = { urls: [withoutHash(req.url)], at: now };
    } else if (tapped.current && now - tapped.current.at <= DOWNLOAD_AFTER_TAP_MS) {
      tapped.current.urls.push(withoutHash(req.url));
    }
  };

  /** Carries out a decision; true lets the load go on in place. */
  const apply = (d: Decision, req: LoadRequest): boolean => {
    const top = req.isTopFrame ?? true;
    if (d === "allow") {
      noteLoad(req);
      return true;
    }
    if (d === "block") {
      // The first page's own chain refused: nothing would show.
      if (top && !settled()) refuse(`its first page was refused (${whereTo(req.url)})`);
      return false;
    }
    if ("outside" in d) {
      openOutside(d.outside);
      return false;
    }
    if ("upgrade" in d) {
      if (upgraded.current.has(d.upgrade)) {
        if (!settled()) refuse("its https address sends it back to http");
        return false;
      }
      upgraded.current.add(d.upgrade);
      loadInPlace(d.upgrade);
      return false;
    }
    return widen(d.widen);
  };

  const onShouldStart = (req: ShouldStartLoadRequest): boolean => {
    const extra = req as ShouldStartLoadRequest & { hasGesture?: boolean };
    const load: LoadRequest = {
      url: req.url,
      isTopFrame: req.isTopFrame,
      navigationType: req.navigationType,
      hasGesture: extra.hasGesture,
    };
    return apply(decide(load, scopes.current, ctx()), load);
  };

  /**
   * D3: what reached the main frame without a decision (Android lets a load through when the
   * answer takes longer than 250 ms; its first load is never asked). Out of the site: stop,
   * step back (or start again), and open outside only if a person started it.
   */
  const postCheck = (url: string) => {
    const u = parseUrl(url);
    if (!u || (u.protocol !== "https:" && u.protocol !== "http:")) return;
    const load: LoadRequest = { url, isTopFrame: true, navigationType: "other" };
    const d = decide(load, scopes.current, ctx());
    if (d === "allow") return;
    if (typeof d === "object" && "widen" in d) {
      if (!widen(d.widen)) web.current?.stopLoading();
      return;
    }
    const now = Date.now();
    if (stopped.current && stopped.current.url === url && now - stopped.current.at < 2000) return;
    stopped.current = { url, at: now };
    web.current?.stopLoading();
    if (typeof d === "object" && "upgrade" in d) {
      apply(d, load);
      return;
    }
    if (page.canGoBack) web.current?.goBack();
    else if (settled()) setRemountKey((k) => k + 1);
    else refuse(`its first page went to ${u.hostname}`);
    if (typeof d === "object" && "outside" in d) openOutside(d.outside);
  };

  const onNavigation = (e: WebViewNavigation) => {
    // Loaded is the load end: Android's state after it still says loading while its progress
    // is under 100, and nothing would say otherwise (the bar never went away).
    const loading = e === finished.current ? false : e.loading;
    // A new load's bar starts from the beginning, not from the last page's end.
    if (loading && !page.loading) setProgress(0);
    setPage({
      url: e.url || page.url,
      canGoBack: e.canGoBack,
      canGoForward: e.canGoForward,
      loading,
    });
    postCheck(e.url);
  };

  /**
   * A file (iOS onFileDownload, Android's patched download event): only ever outside, and
   * only when a person started it: the tapped load (or a redirect of it) turned into a file,
   * or a tap just before. A file the page starts by itself opens nothing.
   */
  const openDownload = (url: string | undefined) => {
    if (!url) return;
    const chain = tapped.current;
    const fromTap =
      chain !== null &&
      Date.now() - chain.at <= DOWNLOAD_AFTER_TAP_MS &&
      chain.urls.includes(withoutHash(url));
    if (fromTap || userInitiated({ url }, ctx())) openOutside(url);
  };

  /**
   * The page guard's messages: never trusted (at most a link opens in the browser). Only the
   * guard's own (it carries this web view's nonce), sent from the parish's own site (a frame
   * of another site, an ad or a widget, is never heard: not even its taps).
   */
  const onMessage = (e: WebViewMessageEvent) => {
    const from = parseUrl(e.nativeEvent.url);
    if (!from || !hostInScope(scopes.current, from.hostname)) return;
    const m = readGuardMessage(e.nativeEvent.data, nonce);
    if (!m) return;
    if (m.kind === "gesture") {
      lastGestureAt.current = Date.now();
      restoreStatusBar();
      return;
    }
    if (m.kind === "shown") {
      // A page that failed (a server's error page) is not the site shown.
      if (erredNow.current) return;
      shown.current = true;
      nowShown();
      return;
    }
    if (m.kind === "top") {
      setPullable(m.top);
      return;
    }
    if (m.outside) {
      if (openableOutside(m.url) && userInitiated({ url: m.url }, ctx())) openOutside(m.url);
      return;
    }
    const load: LoadRequest = { url: m.url, isTopFrame: true, navigationType: "other" };
    const d = decide(load, scopes.current, ctx());
    if (d === "allow") loadInPlace(m.url);
    else if (typeof d === "object" && "outside" in d) openOutside(d.outside);
    else if (typeof d === "object" && "upgrade" in d) loadInPlace(d.upgrade);
    // "block", and a page's own wish to widen the site: nothing.
  };

  /**
   * 1.5.1 round 4 (Android device): the words of a page that came by itself over a prayer wait for
   * it to pause or end, the prayer's own word first ("Finished.", "Paused."); then they are said
   * once, if this page is still the one in front (as the card that comes by itself, naming.ts).
   */
  const holdLoaded = (url: string, words: string) => {
    heldLoaded.current?.();
    const still = () => frontNow.current && !failed.current && announced.current === url;
    let gone = false;
    let soon: ReturnType<typeof setTimeout> | null = null;
    const stop = afterPrayer(() => {
      soon = setTimeout(() => {
        soon = null;
        void whenHeard().then(() => {
          if (gone || !still()) return;
          heldLoaded.current = null;
          announce(words);
        });
      }, PRAYER_WORD_MS);
    }, still);
    heldLoaded.current = () => {
      gone = true;
      stop();
      if (soon) clearTimeout(soon);
    };
  };

  /** "{title} loaded", once for a page, once it has not failed (after its heading is named). */
  const sayLoaded = (url: string, title: string) => {
    if (announced.current === url) return;
    if (sayTimer.current) clearTimeout(sayTimer.current);
    const endedAt = Date.now();
    sayTimer.current = setTimeout(() => {
      sayTimer.current = null;
      if (failed.current || announced.current === url) return;
      announced.current = url;
      const words =
        title && !/^https?:/i.test(title)
          ? t("parish.web.loaded", { title })
          : t("parish.web.loadedNoTitle");
      const acted = Math.max(actedAt?.current ?? 0, lastGestureAt.current, actedHere.current);
      // 1.5.1 round 4: a page that ended NAMED_BY_ITSELF_MS or more after the member last did
      // something, while a prayer is said aloud, came by itself (it was said 9 s after Try again,
      // over the prayer): it waits. Sooner, it answers the member: said as now.
      if (prayerSoundingNow() && endedAt - acted >= NAMED_BY_ITSELF_MS) {
        holdLoaded(url, words);
        return;
      }
      heldLoaded.current?.();
      heldLoaded.current = null;
      announce(words);
    }, LOADED_SAY_DELAY_MS);
  };

  const onLoadEnd = (e: {
    nativeEvent: { url?: string; title?: string; loading?: boolean; code?: unknown };
  }) => {
    if (failed.current) return;
    // The error's own end (onError has dealt with it): no page ended here.
    if (typeof e.nativeEvent.code === "number") return;
    // The end of a page that failed (an HTTP 5xx before the site was there): no page of the site.
    if (erredNow.current) return;
    const url = e.nativeEvent.url ?? "";
    ended.current = { url, at: Date.now(), loadedBefore: loadedOnce.current };
    loadedOnce.current = true;
    tapped.current = null;
    finished.current = e.nativeEvent;
    endPull();
    // Known to show once the error that may follow a failed page's end (Android) has not come.
    if (!toldShown.current && !shownTimer.current) {
      shownTimer.current = setTimeout(() => {
        shownTimer.current = null;
        if (loadedOnce.current) nowShown();
      }, LOADED_SAY_DELAY_MS);
    }
    setPage((p) => (p.loading ? { ...p, loading: false } : p));
    const title = (e.nativeEvent.title ?? "").trim();
    // Out of sight, nothing is said: the page is said once it is on screen.
    if (trial) {
      endedAway.current = { url, title };
      return;
    }
    // A page that began just as the view came on screen may still have its dialogs quieted.
    if (quieted.current) web.current?.injectJavaScript(DIALOGS_BACK_JS);
    sayLoaded(url, title);
  };

  // On screen now (1.5 review, PARISH-1): the page that loaded out of sight is said, once. The
  // screen it is on puts the screen reader on the parish's name first (say waits for that move).
  useEffect(() => {
    if (trial) return;
    // 1.5 polish: on screen, the page's own dialogs are its own again (QUIET_DIALOGS_JS is no
    // longer injected before the pages it loads from now on: the WebView's prop below).
    if (quieted.current) web.current?.injectJavaScript(DIALOGS_BACK_JS);
    const page = endedAway.current;
    endedAway.current = null;
    if (page && loadedOnce.current) sayLoaded(page.url, page.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trial]);

  const onError = (e: {
    preventDefault?: () => void;
    nativeEvent: { url?: string; code?: unknown; domain?: unknown; description?: unknown };
  }) => {
    // Never the library's own (English) error page: the site stays, or the card shows. (Nor the
    // browser's own, which this does not stop: the cover below, 1.5 round 5.)
    e.preventDefault?.();
    const n = e.nativeEvent;
    // Android reports the failed load's end before its error: that end was no page.
    const end = ended.current;
    if (end && end.url === (n.url ?? "") && Date.now() - end.at < 1500) {
      loadedOnce.current = end.loadedBefore;
      ended.current = null;
      endedAway.current = null;
      if (sayTimer.current) clearTimeout(sayTimer.current);
      sayTimer.current = null;
      if (shownTimer.current) clearTimeout(shownTimer.current);
      shownTimer.current = null;
    }
    if (cancelled(n)) return;
    endPull();
    setPage((p) => (p.loading ? { ...p, loading: false } : p));
    // Android's own name for it ("net::ERR_NAME_NOT_RESOLVED") says more than its number.
    const named = typeof n.description === "string" && /^net::ERR_[A-Z_]+$/.test(n.description);
    const why = ["error", n.domain, n.code, named ? n.description : null]
      .filter((part) => part !== undefined && part !== null && part !== "")
      .map(String)
      .join(" ");
    const how = { answered: false, notConnected: notConnectedError(n) };
    if (!settled()) {
      // 1.5 round 5 (pixel-r2 F-errorpage): never the browser's own error page, nor the screen
      // reader in it: covered at once, while the page is tried once more or the card comes.
      markErred();
      firstLoadFailed(why, how);
      return;
    }
    // A later page of a site that showed: iOS keeps the page it was on (WKWebView draws no error
    // page). Android draws its own error page in the site's place, so the site is covered at once
    // and goes as a site that did not answer goes: the card, and the quiet tries bring it back.
    if (platform !== "android" || n.description === ABORTED) return;
    // Round 5 repair: what the member's own move brought, from its start (or now, when its start
    // was not seen): E then says why the page went, even if the app's line said before it that
    // the phone was offline.
    const asked = started.current?.url === (n.url ?? "") ? started.current.at : Date.now();
    cantShow("unreachable", why, { ...how, later: asked });
  };

  const host = displayHost(parseUrl(page.url)?.hostname ?? parseUrl(startUrl)?.hostname ?? "");

  // The old toolbar, as the heading's actions (VoiceOver's rotor, TalkBack's actions menu):
  // only what can be done now. Named here; what each does is looked up when it is chosen.
  const actions: { name: WebAction; label: string }[] = [
    ...(page.canGoBack ? [{ name: "back" as const, label: t("parish.web.back") }] : []),
    ...(page.canGoForward ? [{ name: "forward" as const, label: t("parish.web.forward") }] : []),
    page.loading
      ? { name: "stop" as const, label: t("parish.web.stop") }
      : { name: "reload" as const, label: t("parish.web.reload") },
    { name: "open" as const, label: t("parish.web.openBrowser") },
    ...(onManage ? [{ name: "manage" as const, label: t("myParish.manage") }] : []),
  ];
  const onAction = (e: AccessibilityActionEvent) => {
    actedHere.current = Date.now();
    switch (e.nativeEvent.actionName as WebAction) {
      case "back":
        return web.current?.goBack();
      case "forward":
        return web.current?.goForward();
      case "stop":
        return web.current?.stopLoading();
      case "reload":
        return web.current?.reload();
      case "open":
        return openOutside(page.url);
      case "manage":
        return onManage?.();
    }
  };
  // VoiceOver's escape (two-finger scrub) inside the site: back a page, else the back arrow's.
  const escape = () => {
    if (page.canGoBack) web.current?.goBack();
    else onManage?.();
  };

  const webView = (
    <WebView
      ref={web}
      key={remountKey}
      testID={trial ? "parish-webview-trial" : "parish-webview"}
      source={html ? { html, baseUrl: startUrl } : { uri: startUrl }}
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={onShouldStart}
      // Out of sight, the site's own dialogs are answered by nobody (1.5 polish): never a system
      // dialog over the card, nor the screen reader taken into a site nobody sees.
      injectedJavaScriptBeforeContentLoaded={trial ? QUIET_DIALOGS_JS + guard : guard}
      onMessage={onMessage}
      setSupportMultipleWindows={false}
      javaScriptCanOpenWindowsAutomatically={false}
      onOpenWindow={
        platform === "android" ? (e) => openDownload(e.nativeEvent.targetUrl) : undefined
      }
      onFileDownload={(e) => openDownload(e.nativeEvent.downloadUrl)}
      downloadingMessage={t("parish.web.downloading")}
      lackPermissionToDownloadMessage={t("parish.web.lackPermission")}
      allowsBackForwardNavigationGestures
      allowsLinkPreview={false}
      dataDetectorTypes={NO_DATA_DETECTORS}
      mediaPlaybackRequiresUserAction
      allowsInlineMediaPlayback
      allowsAirPlayForMediaPlayback
      // Left on, every window that opens or closes anywhere in the app (an alert, the
      // keyboard) puts back the status bar the iPhone had when this web view was made: a
      // black clock on the charcoal page once the look had changed (shell/statusBar).
      autoManageStatusBarEnabled={false}
      allowFileAccess={false}
      allowFileAccessFromFileURLs={false}
      allowUniversalAccessFromFileURLs={false}
      mixedContentMode="never"
      geolocationEnabled={false}
      sharedCookiesEnabled={false}
      thirdPartyCookiesEnabled={false}
      textZoom={Math.round(100 * Math.min(fontScale, 2))}
      pullToRefreshEnabled
      applicationNameForUserAgent={USER_AGENT_NAME}
      // The site ends above the tab bar (paddingBottom): nothing to adjust for.
      contentInsetAdjustmentBehavior="never"
      onLoadStart={(e) => {
        started.current = { url: e.nativeEvent.url ?? "", at: Date.now() };
        // Each page's own guard says when it is at its top (until then it is not pulled).
        setPullable(false);
        postCheck(e.nativeEvent.url);
      }}
      onNavigationStateChange={onNavigation}
      onLoadProgress={(e) => {
        const p = e.nativeEvent.progress;
        setProgress(p);
        // Only the bar follows the progress: whether a page shows never waits for it.
        if (p >= 1) {
          setPage((s) => (s.loading ? { ...s, loading: false } : s));
          endPull();
        }
      }}
      onLoadEnd={onLoadEnd}
      onError={onError}
      onHttpError={(e) => {
        if (e.nativeEvent.statusCode >= 500 && !settled()) {
          // The server's own error page is no page of the site: covered, as the browser's is.
          markErred();
          firstLoadFailed(`HTTP ${e.nativeEvent.statusCode}`, {
            answered: true,
            notConnected: false,
          });
        }
      }}
      onContentProcessDidTerminate={() => web.current?.reload()}
      onRenderProcessGone={() => setRemountKey((k) => k + 1)}
      style={{ flex: 1, backgroundColor: colors.paper }}
    />
  );

  // 1.5 round 5: what the web view draws is covered (out of sight and out of reach) while it may be
  // an error page: always once its page failed, and on Android until its first page is drawn.
  const erred = erredStart === remountKey;
  const covered = erred || (platform === "android" && !drawn);

  // One shape out of sight and on screen: the same web view comes on screen with its page.
  return (
    <View style={{ flex: 1 }} testID="parish-web">
      {/*
        The page's heading for the screen reader: the parish's name, which the bar draws at
        the top centre. A one-point strip at the top of the site (nothing to see), read first.
      */}
      <View
        ref={headingRef}
        accessible
        accessibilityRole="header"
        accessibilityLabel={parishName}
        // Which site this is (the host the 1.1 host line showed), said after the name.
        accessibilityValue={host ? { text: host } : undefined}
        accessibilityActions={actions.map(({ name, label }) => ({ name, label }))}
        onAccessibilityAction={onAction}
        pointerEvents="none"
        testID="parish-web-heading"
        style={{ height: 1, alignSelf: "stretch" }}
      />
      <View
        // Out of TalkBack's reach until the page is named (Android): drawn transparent then too, with
        // TalkBack on, for it goes to no view that is not visible to the user, and the web view,
        // holding the input focus, was the first it went to even out of reach (1.5 round 4, round 2).
        style={{
          flex: 1,
          paddingBottom: bottom,
          ...(outOfReach && readerOn ? { opacity: 0 } : null),
        }}
        testID="parish-webview-box"
        onAccessibilityEscape={escape}
        importantForAccessibility={outOfReach ? "no-hide-descendants" : undefined}
      >
        <View
          testID="parish-webview-cover"
          style={covered ? COVERED : UNCOVERED}
          pointerEvents={covered ? "none" : "auto"}
          importantForAccessibility={covered ? "no-hide-descendants" : undefined}
          accessibilityElementsHidden={covered}
          aria-hidden={covered || undefined}
        >
          <PullToReload
            on={platform === "android"}
            enabled={pullable || pulled}
            refreshing={pulled}
            onRefresh={pullToReload}
          >
            {webView}
          </PullToReload>
        </View>
        {/*
          1.5.1 (lane parish, Android tablet A5): never a blank page while the site's first page
          is still to come; out of sight (a quiet try), nobody would see it.
        */}
        {!drawn && !trial ? <SiteLoading /> : null}
        {page.loading ? (
          <View
            testID="parish-web-progress"
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              height: 2,
              width: `${Math.max(5, Math.round(progress * 100))}%`,
              backgroundColor: colors.accentEdge ?? colors.accent,
            }}
          />
        ) : null}
      </View>
    </View>
  );
}

/**
 * 1.5.1 (lane parish, Android tablet A5): what stands in the site's place until its first page is
 * on screen (a site that hangs, a 502 tried once more), where a blank page stood for up to 20 s:
 * "Loading", under a turning circle unless Reduce Motion is on, in the middle of the page on a
 * phone, an iPad or a tablet alike. It goes as the page shows, or with the site's screen when the
 * card comes in its place. Drawn only: never said (the heading has named the page, and no retry is
 * ever announced), never stood on by a screen reader, and every touch goes through to the site.
 */
function SiteLoading() {
  const t = useT();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  return (
    <View
      testID="parish-web-loading"
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        alignItems: "center",
        justifyContent: "center",
        gap: space.close,
        padding: space.gutter,
        backgroundColor: colors.paper,
      }}
    >
      {reduceMotion ? null : (
        <ActivityIndicator testID="parish-web-loading-circle" size="large" color={colors.link} />
      )}
      <Text variant="body" tone="soft" style={{ textAlign: "center" }}>
        {t("site:common.loading")}
      </Text>
    </View>
  );
}

/**
 * 1.5 round 4 (Android): the site out of TalkBack's reach as it comes on screen, until the page
 * has been named (the screen reader put on the parish's name), and for OUT_OF_REACH_MAX_MS at
 * most. Setting a parish as My Parish from another tab took away what TalkBack stood on (the box
 * pressed), and TalkBack put itself on the web view that had just come (it holds the input
 * focus, which TalkBack takes first), saying "Webview", before the app put it on the parish's
 * name. Out of its reach, TalkBack takes the first thing on screen instead (the header's Back),
 * so that tab also names its page sooner then (Screen `namedAtOnce`, app/(tabs)/(parish)). Out of
 * sight (`trial`) the whole screen is out of reach already; iPhone and iPad are left as they are
 * (VoiceOver said nothing before the name). Round 2: "out of reach" (no-hide-descendants) did not
 * keep TalkBack from the web view when the name came late (a first launch): it goes to the view
 * holding the input focus whatever its parents say, but never to one that is not visible to the
 * user, so the site is also drawn transparent meanwhile while a screen reader is on (the box).
 * True while it is.
 */
function useOutOfReachUntilNamed(trial: boolean): boolean {
  // The names made so far as the site came on screen: the next is the page's.
  const [cameAt, setCameAt] = useState<number | null>(() => (trial ? null : namesSoFar()));
  const [wasTrial, setWasTrial] = useState(trial);
  if (wasTrial !== trial) {
    setWasTrial(trial);
    setCameAt(trial ? null : namesSoFar());
  }
  const named = useNamedSince(cameAt);
  /** The coming whose time is up: the site is in reach then, named or not. */
  const [overAt, setOverAt] = useState<number | null>(null);
  useEffect(() => {
    if (cameAt === null || named) return undefined;
    const id = setTimeout(() => setOverAt(cameAt), OUT_OF_REACH_MAX_MS);
    return () => clearTimeout(id);
  }, [cameAt, named]);
  return Platform.OS === "android" && cameAt !== null && !named && overAt !== cameAt;
}

/**
 * Android's pull down to reload around the site (iOS: the web view's own pullToRefreshEnabled;
 * Android's web view has none). A holder that never scrolls and fills the screen, so nothing
 * of the site is cut off and the site scrolls itself; TalkBack sees no scroller in it. It may
 * be pulled only while `enabled` (the guard says the site is at its very top).
 */
function PullToReload({
  on,
  enabled,
  refreshing,
  onRefresh,
  children,
}: {
  on: boolean;
  enabled: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  if (!on) return children;
  return (
    <ScrollView
      testID="parish-web-pull"
      scrollEnabled={false}
      keyboardShouldPersistTaps="always"
      style={{ flex: 1 }}
      contentContainerStyle={{ flex: 1 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          enabled={enabled}
          colors={[colors.accent]}
          onRefresh={onRefresh}
        />
      }
    >
      {children}
    </ScrollView>
  );
}

/**
 * Pure and tested: the room kept under the site. iOS: the tab's safe area (the floating tab
 * bar and the home indicator); Android draws its bar below the page, so none.
 */
export function platformBottom(platform: "ios" | "android", safeBottom: number): number {
  return platform === "ios" ? safeBottom : 0;
}
