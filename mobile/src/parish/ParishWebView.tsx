import Constants from "expo-constants";
import { useFocusEffect, useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { AppState, BackHandler, Platform, useWindowDimensions, View } from "react-native";
import WebView from "react-native-webview";
import type {
  ShouldStartLoadRequest,
  WebViewMessageEvent,
  WebViewNavigation,
} from "react-native-webview/lib/WebViewTypes";

import { announce, spoken } from "@/a11y";
import { Focusable, Text } from "@/components";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { useWindowClass } from "@/theme/layout";
import { space } from "@/theme/tokens";
import { Glyph, type GlyphName } from "./glyphs";
import { useOpenOutside } from "./openOutside";
import { FIRST_LOAD_TIMEOUT_MS } from "./web/config";
import { buildGuardJs, guardNonce, readGuardMessage } from "./web/guard";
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
const TOOLBAR = 44;
/** The host line and the toolbar are chrome: their words grow to 1.5x at most (as the AppBar). */
const CHROME_TEXT_MAX = 1.5;
/** "ViaFidei/1.1.0" in the web view's user agent: this build's own version. */
export const USER_AGENT_NAME = `ViaFidei/${Constants.expoConfig?.version ?? "1"}`;
/**
 * No data detectors (iOS). Always an array, the native prop's own type: only the iOS wrapper
 * turns a string into one, and on Android the string reached the native props parser, which
 * crashed the app as the web view was created. One shared array, so it never "changes".
 */
const NO_DATA_DETECTORS: ["none"] = ["none"];

/**
 * Pure and tested: "Website of {name}", the separator and the host, so the name may be cut
 * short while the separator and the host never are. The separator's spaces do not break.
 */
export function hostLineParts(template: string, name: string, host: string) {
  const at = template.indexOf("{host}");
  if (at === -1) return { lead: template.replace("{name}", name), sep: "", host: "" };
  const before = template.slice(0, at).replace("{name}", name);
  const sep = /[\s·:|–—-]+$/u.exec(before)?.[0] ?? "";
  return {
    lead: before.slice(0, before.length - sep.length),
    sep: sep.replace(/\s/g, " "),
    host: `${host}${template.slice(at + "{host}".length).replace("{name}", name)}`,
  };
}

/** The least height the site keeps while the page around it scrolls. */
export const MIN_WEB_HEIGHT = 320;

/**
 * Pure and tested: the site's own height on a page that scrolls (large text): 60% of the room
 * between the system bars and the tab bar, never under MIN_WEB_HEIGHT.
 */
export function parishWebHeight(windowHeight: number, insets: number, tabBar: number): number {
  return Math.max(MIN_WEB_HEIGHT, Math.round(0.6 * (windowHeight - insets - tabBar)));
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

function ToolButton({
  glyph,
  label,
  hint,
  text,
  disabled,
  onPress,
  testID,
}: {
  glyph: GlyphName;
  label: string;
  hint?: string;
  /** A visible word beside the glyph (wide windows only). */
  text?: string;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const glyphSize = Math.round(22 * Math.min(fontScale, 1.35));
  return (
    <Focusable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minWidth: minTarget,
        minHeight: minTarget,
        paddingHorizontal: text ? space.close : 0,
        borderRadius: minTarget / 2,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.hair + 2,
        opacity: disabled ? 0.38 : 1,
        backgroundColor: pressed ? colors.surfacePressed : "transparent",
      })}
    >
      <Glyph name={glyph} size={glyphSize} color={colors.ink} />
      {text ? (
        <Text variant="button" weight="medium" maxFontSizeMultiplier={1.35}>
          {text}
        </Text>
      ) : null}
    </Focusable>
  );
}

/**
 * The parish's own website inside the Parish tab (DESIGN-1.1 §6.3), locked to that site by
 * src/parish/web: every load is decided by policy.ts, the page guard (guard.ts) stops what a
 * script tries, a post-check stops what slips past (Android's 250 ms answer), and anything
 * outside the site opens outside the app, only when a person started it.
 *
 * Order on every size: the host line ("Website of {name} · {host}", read by everyone, the
 * site's name and address always visible), the toolbar (Back, Forward, Reload, Open in
 * browser), then the site. The web view carries no label of its own, so VoiceOver and
 * TalkBack enter the site's own headings and links. Android's Back steps back through the
 * site while it has pages to go back to.
 */
export function ParishWebView({
  parishName,
  startUrl,
  scope,
  onCantShow,
  html,
  webHeight,
}: {
  parishName: string;
  /** The site's https address. */
  startUrl: string;
  scope: Scope;
  /** The first page cannot be shown (state D: Open website). */
  onCantShow: () => void;
  /** Development only (the lock-down fixture): a page given as HTML, at `startUrl`. */
  html?: string;
  /**
   * The site's own height when the page around it scrolls (large text): the site keeps a
   * usable height whatever the card and the host line take. Otherwise it fills the space.
   */
  webHeight?: number;
}) {
  const t = useT();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { windowClass } = useWindowClass();
  const platform: "ios" | "android" = Platform.OS === "android" ? "android" : "ios";
  const web = useRef<WebRef>(null);
  const openOutside = useOpenOutside();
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
  /** The load a person started (a tapped link) and the redirects it went through. */
  const tapped = useRef<{ urls: string[]; at: number } | null>(null);
  const upgraded = useRef(new Set<string>());
  const announced = useRef<string | null>(null);
  const sayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The last load that ended (Android reports a failed load's end first, then its error). */
  const ended = useRef<{ url: string; at: number; loadedBefore: boolean } | null>(null);
  const stopped = useRef<{ url: string; at: number } | null>(null);
  const failed = useRef(false);
  /** The first page failed once and was tried again (a second failure is "can't show"). */
  const retried = useRef(false);
  const [nonce] = useState(() => guardNonce());
  const [remountKey, setRemountKey] = useState(0);
  const [guard, setGuard] = useState(() => buildGuardJs([scope], platform, nonce));
  const [page, setPage] = useState({
    url: startUrl,
    canGoBack: false,
    canGoForward: false,
    loading: true,
  });
  const [progress, setProgress] = useState(0);

  /**
   * The first page is settled once it has loaded or is on screen: from then on nothing
   * replaces the site with "can't show", and no load widens the site it keeps to.
   */
  const settled = () => loadedOnce.current || shown.current;

  /** State D. `why` names the rule, in the device's log, for a site that will not show. */
  const cantShow = (why: string) => {
    if (failed.current) return;
    failed.current = true;
    console.warn(`[parish-web] can't show ${startUrl}: ${why}`);
    onCantShow();
  };

  /** The first page failed: tried once more from the start, then "can't show". */
  const firstLoadFailed = (why: string) => {
    if (failed.current || settled()) return;
    if (retried.current) {
      cantShow(why);
      return;
    }
    retried.current = true;
    console.warn(`[parish-web] trying ${startUrl} again: ${why}`);
    setRemountKey((k) => k + 1);
  };

  // Each new start (a retry) waits for its own first page.
  useEffect(() => {
    shown.current = false;
  }, [remountKey]);
  // A first page from which nothing at all has come in a minute on screen is "can't show"
  // (state D). The clock starts again each time the tab is shown or the app comes back (a
  // hidden web view may hold its load), and a page drawn or loaded stops it for good.
  useEffect(() => {
    if (!focused || !inFront || settled() || failed.current) return undefined;
    const id = setTimeout(() => {
      if (!settled()) cantShow(`nothing from the site in ${FIRST_LOAD_TIMEOUT_MS / 1000} s`);
    }, FIRST_LOAD_TIMEOUT_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remountKey, focused, inFront]);
  useEffect(
    () => () => {
      if (sayTimer.current) clearTimeout(sayTimer.current);
    },
    [],
  );

  // Android's Back steps back through the site while the Parish tab is shown and the site
  // has a page to go back to; with none, Back does what it does everywhere else.
  const canGoBack = page.canGoBack;
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android" || !canGoBack) return undefined;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        web.current?.goBack();
        return true;
      });
      return () => sub.remove();
    }, [canGoBack]),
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
      cantShow(`a start redirect to ${parseUrl(url)?.hostname ?? "?"} stays outside`);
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
      if (top && !settled()) cantShow(`its first page was refused (${req.url.slice(0, 80)})`);
      return false;
    }
    if ("outside" in d) {
      openOutside(d.outside);
      return false;
    }
    if ("upgrade" in d) {
      if (upgraded.current.has(d.upgrade)) {
        if (!settled()) cantShow("its https address sends it back to http");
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
    else cantShow(`its first page went to ${u.hostname}`);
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
      return;
    }
    if (m.kind === "shown") {
      shown.current = true;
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

  const onLoadEnd = (e: {
    nativeEvent: { url?: string; title?: string; loading?: boolean; code?: unknown };
  }) => {
    if (failed.current) return;
    // The error's own end (onError has dealt with it): no page ended here.
    if (typeof e.nativeEvent.code === "number") return;
    const url = e.nativeEvent.url ?? "";
    ended.current = { url, at: Date.now(), loadedBefore: loadedOnce.current };
    loadedOnce.current = true;
    tapped.current = null;
    finished.current = e.nativeEvent;
    setPage((p) => (p.loading ? { ...p, loading: false } : p));
    if (announced.current === url) return;
    const title = (e.nativeEvent.title ?? "").trim();
    if (sayTimer.current) clearTimeout(sayTimer.current);
    sayTimer.current = setTimeout(() => {
      sayTimer.current = null;
      if (failed.current || announced.current === url) return;
      announced.current = url;
      announce(
        title && !/^https?:/i.test(title)
          ? t("parish.web.loaded", { title })
          : t("parish.web.loadedNoTitle"),
      );
    }, LOADED_SAY_DELAY_MS);
  };

  const onError = (e: {
    preventDefault?: () => void;
    nativeEvent: { url?: string; code?: unknown; domain?: unknown; description?: unknown };
  }) => {
    // Never the library's own (English) error page: the site stays, or state D shows.
    e.preventDefault?.();
    const n = e.nativeEvent;
    // Android reports the failed load's end before its error: that end was no page.
    const end = ended.current;
    if (end && end.url === (n.url ?? "") && Date.now() - end.at < 1500) {
      loadedOnce.current = end.loadedBefore;
      ended.current = null;
      if (sayTimer.current) clearTimeout(sayTimer.current);
      sayTimer.current = null;
    }
    if (cancelled(n)) return;
    setPage((p) => (p.loading ? { ...p, loading: false } : p));
    firstLoadFailed(`error ${String(n.domain ?? "")} ${String(n.code ?? "")}`.trim());
  };

  const host = displayHost(parseUrl(page.url)?.hostname ?? parseUrl(startUrl)?.hostname ?? "");
  const lineTemplate = t("parish.web.hostLine", { name: "{name}", host: "{host}" });
  const parts = hostLineParts(lineTemplate, parishName, host);
  const spokenLine = spoken(t("parish.web.hostLine", { name: parishName, host }));
  const big = fontScale > 1.3;
  const wide = windowClass !== "compact";
  const fixed = webHeight != null;

  return (
    <View style={fixed ? undefined : { flex: 1 }} testID="parish-web">
      <View
        accessible
        accessibilityLabel={spokenLine}
        testID="parish-host-line"
        style={{
          flexDirection: big ? "column" : "row",
          paddingHorizontal: space.gutter,
          paddingTop: space.close,
          paddingBottom: space.tight,
        }}
      >
        {/* Large text: the name on one line, the host on the next (never cut short). */}
        <Text
          variant="meta"
          tone="soft"
          numberOfLines={1}
          maxFontSizeMultiplier={CHROME_TEXT_MAX}
          style={{ flexShrink: 1 }}
        >
          {big ? `${parts.lead}${parts.sep.trimEnd()}` : parts.lead}
        </Text>
        {big ? null : (
          <Text variant="meta" tone="soft" maxFontSizeMultiplier={CHROME_TEXT_MAX}>
            {parts.sep}
          </Text>
        )}
        <Text variant="meta" tone="soft" weight="medium" maxFontSizeMultiplier={CHROME_TEXT_MAX}>
          {parts.host}
        </Text>
      </View>
      <View
        accessibilityRole="toolbar"
        accessibilityLabel={t("parish.web.toolbar")}
        testID="parish-toolbar"
        style={{
          marginHorizontal: space.tight,
          marginBottom: space.tight,
          minHeight: TOOLBAR,
          borderRadius: TOOLBAR / 2,
          borderWidth: 1,
          borderColor: colors.rule,
          backgroundColor: colors.paperBright,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: space.hair,
        }}
      >
        <ToolButton
          testID="web-back"
          glyph="back"
          label={t("parish.web.back")}
          disabled={!page.canGoBack}
          onPress={() => web.current?.goBack()}
        />
        <ToolButton
          testID="web-forward"
          glyph="forward"
          label={t("parish.web.forward")}
          disabled={!page.canGoForward}
          onPress={() => web.current?.goForward()}
        />
        {page.loading ? (
          <ToolButton
            testID="web-stop"
            glyph="stop"
            label={t("parish.web.stop")}
            onPress={() => web.current?.stopLoading()}
          />
        ) : (
          <ToolButton
            testID="web-reload"
            glyph="reload"
            label={t("parish.web.reload")}
            onPress={() => web.current?.reload()}
          />
        )}
        <View style={{ flex: 1 }} />
        <ToolButton
          testID="web-open"
          glyph="external"
          label={t("parish.web.openBrowser")}
          hint={t("parish.web.openBrowserHint", { host })}
          text={wide ? t("site:common.open") : undefined}
          onPress={() => openOutside(page.url)}
        />
      </View>
      <View style={fixed ? { height: webHeight } : { flex: 1 }} testID="parish-webview-box">
        <WebView
          ref={web}
          key={remountKey}
          testID="parish-webview"
          source={html ? { html, baseUrl: startUrl } : { uri: startUrl }}
          originWhitelist={["*"]}
          onShouldStartLoadWithRequest={onShouldStart}
          injectedJavaScriptBeforeContentLoaded={guard}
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
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          mixedContentMode="never"
          geolocationEnabled={false}
          sharedCookiesEnabled={false}
          thirdPartyCookiesEnabled={false}
          textZoom={Math.round(100 * Math.min(fontScale, 2))}
          // Android: inside a page that scrolls, the site keeps its own scrolling.
          nestedScrollEnabled={fixed}
          pullToRefreshEnabled
          applicationNameForUserAgent={USER_AGENT_NAME}
          contentInsetAdjustmentBehavior={fixed ? "never" : "automatic"}
          onLoadStart={(e) => postCheck(e.nativeEvent.url)}
          onNavigationStateChange={onNavigation}
          onLoadProgress={(e) => {
            const p = e.nativeEvent.progress;
            setProgress(p);
            // Only the bar follows the progress: whether a page shows never waits for it.
            if (p >= 1) setPage((s) => (s.loading ? { ...s, loading: false } : s));
          }}
          onLoadEnd={onLoadEnd}
          onError={onError}
          onHttpError={(e) => {
            if (e.nativeEvent.statusCode >= 500) {
              firstLoadFailed(`HTTP ${e.nativeEvent.statusCode}`);
            }
          }}
          onContentProcessDidTerminate={() => web.current?.reload()}
          onRenderProcessGone={() => setRemountKey((k) => k + 1)}
          style={{ flex: 1, backgroundColor: colors.paper }}
        />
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
