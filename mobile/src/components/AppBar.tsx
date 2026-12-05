import { useEffect, useState, type ReactNode } from "react";
import { Animated, Image, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useA11yFlag, useReduceMotion } from "@/a11y";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useShellChrome } from "@/shell/chrome";
import { useIsPadRegular, useTheme } from "@/theme";
import { motion, size, space, tracking, type } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { Text } from "./Text";

const MARK = require("../../assets/images/header-mark.png");

export type AppBarMode = "tab" | "stack" | "modal";

/** The bar's words grow with the reader's text size, never past 1.5x (chrome, as the tab bar). */
const BAR_TEXT_MAX = 1.5;
/** The bar's icons keep pace with its words, up to this. */
const ICON_MAX = 1.35;

/**
 * Pure and tested: what the bar draws (DESIGN-1.1 §2.4).
 * - Phones, tab roots: the lockup centred, Search on the right.
 * - iPad (not compact): the lockup at the leading edge (the system tab bar floats at the top
 *   centre), Search on the right.
 * - Android tablets with the rail: no bar on tab roots (the rail carries the lockup and
 *   Search); pushed screens show only Back and the compact title.
 * - Pushed screens: Back on the left, the compact title in the middle, Search on the right.
 * - The account modals: Close on the left, the compact title, no Search.
 */
export function appBarPlan(opts: {
  mode: AppBarMode;
  padRegular: boolean;
  brandInRail: boolean;
  searchInRail: boolean;
  showSearch: boolean;
}): {
  shown: boolean;
  left: "none" | "lockup" | "back" | "close";
  center: "none" | "lockup" | "title";
  search: boolean;
} {
  const { mode, padRegular, brandInRail, searchInRail, showSearch } = opts;
  if (mode === "tab") {
    if (brandInRail) return { shown: false, left: "none", center: "none", search: false };
    return {
      shown: true,
      left: padRegular ? "lockup" : "none",
      center: padRegular ? "none" : "lockup",
      search: showSearch,
    };
  }
  if (mode === "modal") return { shown: true, left: "close", center: "title", search: false };
  return { shown: true, left: "back", center: "title", search: showSearch && !searchInRail };
}

/** Liquid Glass is drawn on iOS 26+ only, and never with Reduce Transparency or more contrast. */
function glassAvailable(): boolean {
  if (Platform.OS !== "ios") return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const g = require("expo-glass-effect") as typeof import("expo-glass-effect");
    return g.isLiquidGlassAvailable() && g.isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

/**
 * The crucifix and the wordmark as one button that goes to Today ("Via Fidei, Today"). With
 * large text only the mark is drawn (the name is still spoken). Long-press shows the Large
 * Content Viewer on iOS.
 */
export function AppBarLockup() {
  const t = useT();
  const router = useNav();
  const { minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const markOnly = fontScale > 1.3;
  return (
    <Focusable
      testID="header-home"
      accessibilityRole="button"
      accessibilityLabel={t("nav.homeMark")}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle="Via Fidei"
      onPress={() => router.navigate("/")}
      style={{
        minHeight: minTarget,
        minWidth: minTarget,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.close - 2,
        paddingHorizontal: space.tight,
      }}
    >
      {/* The website's own crucifix logo (the same artwork in both themes). */}
      <Image
        source={MARK}
        style={{ width: size.markBar.w, height: size.markBar.h }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      {markOnly ? null : (
        // The website's wordmark: Cormorant capitals spaced .34em.
        <Text
          variant="wordmarkBar"
          numberOfLines={1}
          style={{ letterSpacing: type.wordmarkBar.size * tracking.wordmark }}
          maxFontSizeMultiplier={BAR_TEXT_MAX}
        >
          VIA FIDEI
        </Text>
      )}
    </Focusable>
  );
}

/**
 * The app bar on every screen (DESIGN-1.1 §2.4; replaces 1.0's Header). Transparent while
 * the page is at its top; once content scrolls under it, Liquid Glass tinted with the paper
 * (iOS 26+), else the paper at 0.94 with a hairline (solid paper and the stronger rule with
 * Reduce Transparency or Increase Contrast). The change cross-fades (instant with Reduce
 * Motion). On a pushed screen the compact title fades in once the large title has scrolled
 * away; it is only drawn (the screen's heading already says it), never read twice.
 */
export function AppBar({
  mode = "tab",
  title,
  showSearch = true,
  scrolled = false,
  compactTitle = false,
  onClose,
}: {
  mode?: AppBarMode;
  /** The compact title (pushed screens and modals). */
  title?: string;
  showSearch?: boolean;
  /** Content is under the bar. */
  scrolled?: boolean;
  /** The large title has scrolled away: the compact title shows. */
  compactTitle?: boolean;
  /** Close in a modal (default: back). */
  onClose?: () => void;
}) {
  const { colors, minTarget } = useTheme();
  const t = useT();
  const router = useNav();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const reduceTransparency = useA11yFlag("reduceTransparency");
  const highContrast = useA11yFlag("highContrast");
  const chrome = useShellChrome();
  const padRegular = useIsPadRegular();
  const { fontScale } = useWindowDimensions();
  const plan = appBarPlan({
    mode,
    padRegular,
    brandInRail: chrome.brandInRail,
    searchInRail: chrome.searchInRail,
    showSearch,
  });
  const icon = Math.round(24 * Math.min(fontScale, ICON_MAX));
  const solid = reduceTransparency || highContrast;
  const [glass] = useState(() => glassAvailable());
  const useGlass = glass && !solid;

  // The bar's ground and the compact title cross-fade (160 ms, linear).
  const [ground] = useState(() => new Animated.Value(scrolled ? 1 : 0));
  const [named] = useState(() => new Animated.Value(compactTitle ? 1 : 0));
  useEffect(() => {
    const to = scrolled ? 1 : 0;
    if (reduceMotion) ground.setValue(to);
    else
      Animated.timing(ground, {
        toValue: to,
        duration: motion.fast,
        useNativeDriver: true,
      }).start();
  }, [scrolled, reduceMotion, ground]);
  useEffect(() => {
    const to = compactTitle ? 1 : 0;
    if (reduceMotion) named.setValue(to);
    else
      Animated.timing(named, { toValue: to, duration: motion.fast, useNativeDriver: true }).start();
  }, [compactTitle, reduceMotion, named]);

  if (!plan.shown) return null;

  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const slot = { flex: 1, flexDirection: "row" as const, alignItems: "center" as const };
  // An iOS modal is a sheet that starts below the status bar, so the window's top inset would
  // leave an empty band above Close (React Navigation's own header drops it there too).
  const top = mode === "modal" && Platform.OS === "ios" ? space.tight : insets.top;

  let glassView: ReactNode = null;
  if (useGlass) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { GlassView } = require("expo-glass-effect") as typeof import("expo-glass-effect");
    glassView = (
      <GlassView
        pointerEvents="none"
        glassEffectStyle={{
          style: scrolled ? "regular" : "none",
          animate: !reduceMotion,
          animationDuration: motion.fast / 1000,
        }}
        tintColor={colors.glassTint}
        style={StyleSheet.absoluteFill}
      />
    );
  }

  return (
    <View
      testID="app-bar"
      style={{
        paddingTop: top,
        paddingLeft: Math.max(insets.left, space.tight),
        paddingRight: Math.max(insets.right, 2),
      }}
    >
      {glassView ?? (
        <Animated.View
          pointerEvents="none"
          testID="app-bar-ground"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: ground,
              backgroundColor: solid ? colors.paper : colors.barSolid,
              borderBottomWidth: 1,
              borderBottomColor: solid ? colors.ruleStrong : colors.rule,
            },
          ]}
        />
      )}
      <View style={{ minHeight: minTarget, flexDirection: "row", alignItems: "center" }}>
        <View style={[slot, { justifyContent: "flex-start" }]}>
          {plan.left === "lockup" ? <AppBarLockup /> : null}
          {plan.left === "back" ? (
            <Focusable
              testID="header-back"
              accessibilityRole="button"
              accessibilityLabel={t("nav.back")}
              accessibilityShowsLargeContentViewer
              accessibilityLargeContentTitle={t("nav.back")}
              onPress={back}
              style={{
                minHeight: minTarget,
                minWidth: minTarget,
                flexDirection: "row",
                alignItems: "center",
                paddingRight: space.tight,
              }}
            >
              <Icon name="back" color={colors.link} size={icon} />
              <Text
                variant="meta"
                tone="link"
                weight="medium"
                importantForAccessibility="no"
                accessibilityElementsHidden
                maxFontSizeMultiplier={BAR_TEXT_MAX}
                numberOfLines={1}
              >
                {t("nav.back")}
              </Text>
            </Focusable>
          ) : null}
          {plan.left === "close" ? (
            <Focusable
              testID="header-close"
              accessibilityRole="button"
              accessibilityLabel={t("nav.close")}
              accessibilityShowsLargeContentViewer
              accessibilityLargeContentTitle={t("nav.close")}
              onPress={onClose ?? back}
              style={{
                minHeight: minTarget,
                minWidth: minTarget,
                justifyContent: "center",
                paddingHorizontal: space.tight,
              }}
            >
              <Text
                variant="action"
                tone="link"
                weight="medium"
                maxFontSizeMultiplier={BAR_TEXT_MAX}
                numberOfLines={1}
              >
                {t("nav.close")}
              </Text>
            </Focusable>
          ) : null}
        </View>
        {plan.center === "lockup" ? <AppBarLockup /> : null}
        {plan.center === "title" && title ? (
          <Animated.View
            testID="app-bar-title"
            style={{ opacity: named, flexShrink: 1, maxWidth: "56%" }}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            <Text
              variant="compactTitle"
              numberOfLines={1}
              ellipsizeMode="middle"
              maxFontSizeMultiplier={BAR_TEXT_MAX}
              style={{ textAlign: "center" }}
            >
              {title}
            </Text>
          </Animated.View>
        ) : null}
        <View style={[slot, { justifyContent: "flex-end" }]}>
          {plan.search ? (
            <Focusable
              testID="header-search"
              accessibilityRole="button"
              accessibilityLabel={t("site:nav.search")}
              accessibilityHint={t("nav.searchHint")}
              accessibilityShowsLargeContentViewer
              accessibilityLargeContentTitle={t("site:nav.search")}
              onPress={() => router.push("/search")}
              style={{
                minHeight: minTarget,
                minWidth: minTarget,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="search" size={icon} />
            </Focusable>
          ) : null}
        </View>
      </View>
    </View>
  );
}
