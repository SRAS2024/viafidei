import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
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
import { FIRST_LOAD_TIMEOUT_MS, FIRST_PAGE_SHOWN_PROGRESS } from "./web/config";
import { buildGuardJs, readGuardMessage } from "./web/guard";
import {
  decide,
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
const TOOLBAR = 44;
/**
 * No data detectors (iOS). Always an array, the native prop's own type: only the iOS wrapper
 * turns a string into one, and on Android the string reached the native props parser, which
 * crashed the app as the web view was created. One shared array, so it never "changes".
 */
const NO_DATA_DETECTORS: ["none"] = ["none"];

/** Pure and tested: "Website of {name}" and the host, so the host never truncates. */
export function hostLineParts(template: string, name: string, host: string) {
  const at = template.indexOf("{host}");
  if (at === -1) return { lead: template.replace("{name}", name), host: "" };
  return {
    lead: template.slice(0, at).replace("{name}", name),
    host: `${host}${template.slice(at + "{host}".length).replace("{name}", name)}`,
  };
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
 * TalkBack enter the site's own headings and links.
 */
export function ParishWebView({
  parishName,
  startUrl,
  scope,
  onCantShow,
  html,
}: {
  parishName: string;
  /** The site's https address. */
  startUrl: string;
  scope: Scope;
  /** The first page cannot be shown (state D: Open website). */
  onCantShow: () => void;
  /** Development only (the lock-down fixture): a page given as HTML, at `startUrl`. */
  html?: string;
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
  /** The first page is on screen, though a part of it may still be loading. */
  const shown = useRef(false);
  const lastGestureAt = useRef(0);
  const lastUserLoadAt = useRef(0);
  const upgraded = useRef(new Set<string>());
  const announced = useRef<string | null>(null);
  const stopped = useRef<{ url: string; at: number } | null>(null);
  const failed = useRef(false);
  const [remountKey, setRemountKey] = useState(0);
  const [guard, setGuard] = useState(() => buildGuardJs([scope], platform));
  const [page, setPage] = useState({
    url: startUrl,
    canGoBack: false,
    canGoForward: false,
    loading: true,
  });
  const [progress, setProgress] = useState(0);

  const cantShow = () => {
    if (failed.current) return;
    failed.current = true;
    onCantShow();
  };

  // A first page that has not shown in 20 s is "can't show" (state D); one on screen stays.
  useEffect(() => {
    shown.current = false;
    const id = setTimeout(() => {
      if (!loadedOnce.current && !shown.current) cantShow();
    }, FIRST_LOAD_TIMEOUT_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remountKey]);

  const ctx = (): DecideContext => ({
    now: Date.now(),
    lastGestureAt: lastGestureAt.current,
    loadedOnce: loadedOnce.current,
    platform,
  });

  const loadInPlace = (url: string) =>
    web.current?.injectJavaScript(`window.location.assign(${JSON.stringify(url)});true;`);

  /** A start redirect to another site: widened (the guard learns it too), or "can't show". */
  const widen = (url: string): boolean => {
    const next = widenScopes(scopes.current, url);
    if (!next) {
      cantShow();
      return false;
    }
    scopes.current = next;
    const js = buildGuardJs(next, platform);
    setGuard(js);
    web.current?.injectJavaScript(js);
    return true;
  };

  /** Carries out a decision; true lets the load go on in place. */
  const apply = (d: Decision, req: LoadRequest): boolean => {
    const top = req.isTopFrame ?? true;
    if (d === "allow") {
      if (top && userInitiated(req, ctx())) lastUserLoadAt.current = Date.now();
      return true;
    }
    if (d === "block") {
      // The first page's own chain refused: nothing would show.
      if (top && !loadedOnce.current) cantShow();
      return false;
    }
    if ("outside" in d) {
      openOutside(d.outside);
      return false;
    }
    if ("upgrade" in d) {
      if (upgraded.current.has(d.upgrade)) {
        if (!loadedOnce.current) cantShow();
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
    else if (loadedOnce.current) setRemountKey((k) => k + 1);
    else cantShow();
    if (typeof d === "object" && "outside" in d) openOutside(d.outside);
  };

  const onNavigation = (e: WebViewNavigation) => {
    setPage({
      url: e.url || page.url,
      canGoBack: e.canGoBack,
      canGoForward: e.canGoForward,
      loading: e.loading,
    });
    postCheck(e.url);
  };

  /** A file (iOS onFileDownload, Android's patched download event): only ever outside. */
  const openDownload = (url: string | undefined) => {
    if (!url) return;
    const recent = Date.now() - lastUserLoadAt.current <= DOWNLOAD_AFTER_TAP_MS;
    if (recent || userInitiated({ url }, ctx())) openOutside(url);
  };

  /** The page guard's messages: never trusted (at most a link opens in the browser). */
  const onMessage = (e: WebViewMessageEvent) => {
    const m = readGuardMessage(e.nativeEvent.data);
    if (!m) return;
    if (m.kind === "gesture") {
      lastGestureAt.current = Date.now();
      return;
    }
    if (m.outside) {
      if (userInitiated({ url: m.url }, ctx())) openOutside(m.url);
      return;
    }
    const load: LoadRequest = { url: m.url, isTopFrame: true, navigationType: "other" };
    const d = decide(load, scopes.current, ctx());
    if (d === "allow") loadInPlace(m.url);
    else if (typeof d === "object" && "outside" in d) openOutside(d.outside);
    else if (typeof d === "object" && "upgrade" in d) loadInPlace(d.upgrade);
    // "block", and a page's own wish to widen the site: nothing.
  };

  const onLoadEnd = (e: { nativeEvent: { url?: string; title?: string; loading?: boolean } }) => {
    if (failed.current) return;
    const url = e.nativeEvent.url ?? "";
    loadedOnce.current = true;
    if (announced.current === url) return;
    announced.current = url;
    const title = (e.nativeEvent.title ?? "").trim();
    announce(
      title && !/^https?:/i.test(title)
        ? t("parish.web.loaded", { title })
        : t("parish.web.loadedNoTitle"),
    );
  };

  const host = displayHost(parseUrl(page.url)?.hostname ?? parseUrl(startUrl)?.hostname ?? "");
  const lineTemplate = t("parish.web.hostLine", { name: "{name}", host: "{host}" });
  const parts = hostLineParts(lineTemplate, parishName, host);
  const spokenLine = spoken(t("parish.web.hostLine", { name: parishName, host }));
  const big = fontScale > 1.3;
  const wide = windowClass !== "compact";

  return (
    <View style={{ flex: 1 }} testID="parish-web">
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
        <Text
          variant="meta"
          tone="soft"
          numberOfLines={big ? undefined : 1}
          style={{ flexShrink: 1 }}
        >
          {parts.lead}
        </Text>
        <Text variant="meta" tone="soft" weight="medium">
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
      <View style={{ flex: 1 }}>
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
          pullToRefreshEnabled
          applicationNameForUserAgent="ViaFidei/1.1"
          contentInsetAdjustmentBehavior="automatic"
          onLoadStart={(e) => postCheck(e.nativeEvent.url)}
          onNavigationStateChange={onNavigation}
          onLoadProgress={(e) => {
            const p = e.nativeEvent.progress;
            setProgress(p);
            if (p >= FIRST_PAGE_SHOWN_PROGRESS) shown.current = true;
          }}
          onLoadEnd={onLoadEnd}
          onError={() => {
            if (!loadedOnce.current) cantShow();
          }}
          onHttpError={(e) => {
            if (e.nativeEvent.statusCode >= 500 && !loadedOnce.current) cantShow();
          }}
          onContentProcessDidTerminate={() => web.current?.reload()}
          onRenderProcessGone={() => setRemountKey((k) => k + 1)}
          style={{ flex: 1, backgroundColor: colors.paper }}
        />
        {page.loading ? (
          <View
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
