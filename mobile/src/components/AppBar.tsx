import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import {
  Animated,
  Image,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useA11yFlag, useReduceMotion, type ViewRef } from "@/a11y";
import type { SectionKey } from "@/api/types";
import { goToMainPage, takeMenuChoice, usePageNavigation } from "@/explore/navigation";
import { MorphIcon, type Glyph } from "@/explore/MorphIcon";
import { useT } from "@/i18n";
import { sectionTitle } from "@/routes/hub";
import { useNav } from "@/routes/nav";
import { LIST_SEARCH, sectionSearchHref } from "@/screens/search";
import { LOCKUP, noteHeaderLockup } from "@/shell/lockupFrame";
import { useLists } from "@/store/lists";
import { useIsPadRegular, useTheme, windowClassFor, type WindowClass } from "@/theme";
import { motion, size, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

const MARK = require("../../assets/images/header-mark.png");

/**
 * 1.2 contract 2: "explore" (Explore's pages: the lockup, the bell on the main page or a search
 * bar elsewhere, the ≡ menu), "menu" (the bookshelf menu: its X), "tab" (the other tabs' first
 * pages: the lockup), "stack" (pushed pages in the other tabs: Back), "modal" (the account
 * pages: Close).
 */
export type AppBarMode = "explore" | "menu" | "tab" | "stack" | "modal";

/**
 * A button at the bar's top right (1.2 contract 2: `headerAction`): its words, or (1.3) a line
 * icon (the journals' "+" and "More") whose `label` is what the screen reader says.
 */
export type HeaderAction = {
  label: string;
  onPress: () => void;
  testID?: string;
  hint?: string;
  icon?: IconName;
};

/** The bell on the Explore main page (E6): its panel is the Screen's. */
export type BellState = {
  open: boolean;
  unread: number;
  onToggle: () => void;
  ref?: Ref<ViewRef>;
};

/** The bar's words grow with the reader's text size, never past 1.5x (chrome, as the tab bar). */
const BAR_TEXT_MAX = LOCKUP.wordmark.maxScale;
/** The bar's icons keep pace with its words, up to this. */
const ICON_MAX = 1.35;
/** Narrower than this, the search bar is drawn as its magnifier alone. */
export const SEARCH_FIELD_MIN = 120;
/**
 * The wordmark's width at 1x (Cormorant SemiBold 17 in capitals, spaced .34em), as drawn on
 * "VF S3 iPhone": the lockup with it is 174.1 pt (8 + 22 + 10 + this + 8).
 */
export const WORDMARK_WIDTH = 126.1;
/**
 * A section's search bar keeps the lockup's wordmark only while that leaves the field this
 * much room; less (every phone), the lockup is the crucifix alone (still "Via Fidei, Home"),
 * so "Search Spiritual Life" fits whole even on a 375 pt phone.
 */
export const SEARCH_WITH_WORDMARK_MIN = 180;
/** The field's own chrome around its words: padding, the magnifier, the gap, the edge. */
const FIELD_CHROME = 2 * (space.close - 2) + 18 + (space.tight - 2) + 2;

/**
 * Pure and tested: whether a section's bar keeps the wordmark beside its search bar. `row` is
 * the bar's row (0 until measured: the wordmark stays), `target` a control's side (44 pt /
 * 48 dp), `back` whether Back stands before the lockup.
 */
export function searchKeepsWordmark(opts: {
  row: number;
  target: number;
  fontScale: number;
  back: boolean;
}): boolean {
  if (opts.row <= 0) return true;
  if (opts.fontScale > LOCKUP.markOnlyAbove) return false;
  const lockup = 2 * (LOCKUP.left - LOCKUP.rowPadding) + LOCKUP.mark.w + LOCKUP.gap;
  const word = WORDMARK_WIDTH * opts.fontScale;
  const fixed = (opts.back ? opts.target : 0) + opts.target + space.tight;
  return opts.row - fixed - (lockup + word) >= SEARCH_WITH_WORDMARK_MIN;
}

/**
 * Pure and tested: what the search bar draws in `room` (its own width; 0 until measured): the
 * whole "Search prayers" when it fits, else the short "Search", else the magnifier alone (the
 * website's phone header). A word is never cut. Above 1.3x text it is the magnifier.
 */
export function searchFieldContent(opts: {
  room: number;
  full: number;
  short: number;
  fontScale: number;
}): "full" | "short" | "icon" {
  if (opts.fontScale > LOCKUP.markOnlyAbove) return "icon";
  if (opts.room <= 0) return "full";
  if (opts.room < SEARCH_FIELD_MIN) return "icon";
  // The words are measured once drawn; until then the field is drawn whole.
  if (opts.full <= 0) return "full";
  if (opts.full + FIELD_CHROME <= opts.room) return "full";
  if (opts.short > 0 && opts.short + FIELD_CHROME <= opts.room) return "short";
  return "icon";
}
/** Whether `text` begins with the word `word` (a whole word; Chinese has no spaces between). */
function beginsWithWord(text: string, word: string): boolean {
  const a = text.toLocaleLowerCase();
  const b = word.toLocaleLowerCase();
  if (!b || !a.startsWith(b)) return false;
  const next = a.slice(b.length, b.length + 1);
  return !next || !/[\p{L}\p{N}]/u.test(next) || /\p{Script=Han}/u.test(next);
}

/**
 * Pure and tested: the search bar's spoken name for what it draws. Voice Control finds a
 * control by the words it shows, so those words begin its name: the whole words when they are
 * drawn (a parish search shows the website's "Name, city or postal code"); the page's own
 * words when the short "Search" or the magnifier is drawn, led by "Search" where they do not
 * already begin with it ("Suche: Gebete durchsuchen").
 */
export function searchBarName(
  content: "full" | "short" | "icon",
  words: { label: string; full: string; short: string },
): string {
  if (content === "full") return words.full;
  if (content === "icon" || beginsWithWord(words.label, words.short)) return words.label;
  return `${words.short}: ${words.label}`;
}

/** On an iPad the search bar keeps clear of the system's floating tab bar in the middle. */
const SEARCH_FIELD_MAX_PAD = 260;
/** On any other medium or expanded window (an Android tablet too) the field stops here. */
export const SEARCH_FIELD_MAX_WIDE = 320;

/**
 * Pure and tested: the widest the search field is drawn. A phone's field takes what the row
 * leaves; on a tablet it stops at a field's width instead of running across the bar, on
 * Android as on iPad (whose floating tab bar asks for a little less).
 */
export function searchFieldMax(padRegular: boolean, windowClass: WindowClass): number | undefined {
  if (padRegular) return SEARCH_FIELD_MAX_PAD;
  return windowClass === "compact" ? undefined : SEARCH_FIELD_MAX_WIDE;
}

export type AppBarPlan = {
  /** What stands at the top left, before the lockup. */
  leading: "none" | "back" | "close" | "menuClose";
  lockup: boolean;
  /** The compact title in the middle (pushed pages and modals). */
  title: boolean;
  /** What stands at the top right, in order. */
  trailing: ("bell" | "search" | "menu" | "action" | "slot")[];
};

/**
 * Pure and tested: what the bar draws (1.2 contract 2).
 * - explore, the main page: the lockup at the top left; the bell, then ≡ at the top right.
 * - explore, any other page: Back, the lockup; the search bar, then ≡.
 * - menu: the X (the ≡ turned into it), the lockup.
 * - tab (the other tabs' first pages): the lockup, where Explore has it; a page's action.
 * - stack: Back (unless a tab's first page that does not ask for it), the compact title, then a
 *   page's action, or the slot (Complete, on a prayer opened from a reminder).
 * - modal: Close, the compact title.
 */
export function appBarPlan(opts: {
  mode: AppBarMode;
  home?: boolean;
  back?: boolean;
  action?: boolean;
  slot?: boolean;
}): AppBarPlan {
  const { mode, home = false, back = true, action = false, slot = false } = opts;
  switch (mode) {
    case "explore":
      return {
        leading: home ? "none" : "back",
        lockup: true,
        title: false,
        trailing: home ? ["bell", "menu"] : ["search", "menu"],
      };
    case "menu":
      return { leading: "menuClose", lockup: true, title: false, trailing: [] };
    case "tab":
      return { leading: "none", lockup: true, title: false, trailing: action ? ["action"] : [] };
    case "modal":
      return { leading: "close", lockup: false, title: true, trailing: [] };
    default:
      return {
        leading: back ? "back" : "none",
        lockup: false,
        title: true,
        trailing: slot ? ["slot"] : action ? ["action"] : [],
      };
  }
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
 * The crucifix and the wordmark as one button (the website's HeaderBrand): it goes back to the
 * Explore main page from any page of any tab ("Via Fidei, Home"). With large text only the mark
 * is drawn (the name is still spoken). Long-press shows the Large Content Viewer on iOS. Where
 * it stands is src/shell/lockupFrame.ts; when it is the first thing in the bar (a tab's first
 * page), the bar has it report where its crucifix really is (`measure`), and the landing's
 * entering ends there.
 */
export function AppBarLockup({
  markRef,
  markAlone = false,
}: {
  markRef?: Ref<ViewRef>;
  /** The crucifix alone (a section's bar on a phone, so its search bar fits). */
  markAlone?: boolean;
} = {}) {
  const t = useT();
  const router = useNav();
  const navigation = usePageNavigation();
  const { minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const markOnly = markAlone || fontScale > LOCKUP.markOnlyAbove;
  return (
    <Focusable
      testID="header-home"
      accessibilityRole="button"
      accessibilityLabel={t("explore.lockup")}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle="Via Fidei"
      onPress={() => {
        if (!goToMainPage(navigation)) router.navigate("/");
      }}
      style={{
        minHeight: minTarget,
        minWidth: minTarget,
        flexDirection: "row",
        alignItems: "center",
        gap: LOCKUP.gap,
        paddingHorizontal: LOCKUP.left - LOCKUP.rowPadding,
        flexShrink: 0,
      }}
    >
      {/* The website's own crucifix logo (the same artwork in both themes). */}
      <View ref={markRef} collapsable={false}>
        <Image
          source={MARK}
          style={{ width: LOCKUP.mark.w, height: LOCKUP.mark.h }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      </View>
      {markOnly ? null : (
        // The website's wordmark: Cormorant capitals spaced .34em.
        <Text
          variant="wordmarkBar"
          numberOfLines={1}
          style={{ letterSpacing: LOCKUP.wordmark.letterSpacing }}
          maxFontSizeMultiplier={BAR_TEXT_MAX}
        >
          VIA FIDEI
        </Text>
      )}
    </Focusable>
  );
}

/** A 44 pt (48 dp) square button holding one icon. */
function IconButton({
  testID,
  label,
  hint,
  value,
  expanded,
  onPress,
  children,
  buttonRef,
}: {
  testID: string;
  label: string;
  hint?: string;
  value?: string;
  expanded?: boolean;
  onPress: () => void;
  children: ReactNode;
  buttonRef?: Ref<ViewRef>;
}) {
  const { minTarget } = useTheme();
  return (
    <Focusable
      ref={buttonRef}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityValue={value ? { text: value } : undefined}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      onPress={onPress}
      style={{
        minHeight: minTarget,
        minWidth: minTarget,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {children}
    </Focusable>
  );
}

/** The leading Back arrow; it was the menu's X when the menu opened this page (E4). */
function BackArrow({ onPress, icon, hint }: { onPress: () => void; icon: number; hint?: string }) {
  const t = useT();
  const { colors } = useTheme();
  const [from] = useState<Glyph>(() => (takeMenuChoice() ? "close" : "arrow"));
  return (
    <IconButton testID="header-back" label={t("nav.back")} hint={hint} onPress={onPress}>
      <MorphIcon from={from} to="arrow" size={icon} color={colors.ink} />
    </IconButton>
  );
}

/**
 * The search bar of an Explore section (E2, E8): a button drawn as a field, in the words of the
 * page it opens ("Search prayers"), that opens search inside the section, with the keyboard up. Where the row has too little room
 * (a narrow phone, large text) it is the magnifier alone, with the same name.
 */
function SearchBar({
  section,
  icon,
  maxField,
}: {
  section?: SectionKey;
  icon: number;
  /** The widest the field is drawn (searchFieldMax); none on a phone. */
  maxField: number | undefined;
}) {
  const t = useT();
  const router = useNav();
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  // The words' own widths (drawn unseen, on one line), so the field never cuts a word.
  const [words, setWords] = useState({ full: 0, short: 0 });
  // The words of the page it opens: the website's list search ("Search the Doctors of the
  // Church"), or "Search Liturgy" where the website has none.
  const listWords = section ? LIST_SEARCH[section] : undefined;
  const label = listWords
    ? t(listWords)
    : section
      ? t("explore.searchIn", { section: t(sectionTitle(section)) })
      : t("site:nav.search");
  // Drawn when they fit: those words, or for parishes the website's own shorter field words.
  const full = section === "parishes" ? t("site:listSearch.parishesPlaceholder") : label;
  const short = t("site:nav.search");
  // The list's filter rides along, so a search can be narrowed by category (the website's).
  const open = () =>
    router.push(
      sectionSearchHref(section, section ? useLists.getState().lists[section]?.filter : null),
    );
  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setWidth((v) => (Math.abs(v - w) < 1 ? v : w));
  };
  const measured = (key: "full" | "short") => (e: LayoutChangeEvent) => {
    const w = Math.ceil(e.nativeEvent.layout.width);
    setWords((v) => (v[key] === w ? v : { ...v, [key]: w }));
  };
  const room = Math.max(0, Math.min(width - space.tight, maxField ?? Number.POSITIVE_INFINITY));
  const content = searchFieldContent({
    room: width > 0 ? room : 0,
    full: words.full,
    short: words.short,
    fontScale,
  });
  const name = searchBarName(content, { label, full, short });
  const measuring = (key: "full" | "short", text: string) => (
    <Text
      key={key}
      testID={`header-search-measure-${key}`}
      variant="meta"
      numberOfLines={1}
      maxFontSizeMultiplier={BAR_TEXT_MAX}
      onLayout={measured(key)}
    >
      {text}
    </Text>
  );
  return (
    <View
      testID="header-search-box"
      onLayout={onLayout}
      style={{
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        justifyContent: "flex-end",
        paddingLeft: space.tight,
      }}
    >
      {/* Unseen and unspoken: the words at their natural width, to know whether they fit. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 1000,
          flexDirection: "row",
          alignItems: "flex-start",
          gap: 40,
          opacity: 0,
        }}
      >
        {measuring("full", full)}
        {measuring("short", short)}
      </View>
      {content === "icon" ? (
        <IconButton testID="header-search" label={name} hint={t("nav.searchHint")} onPress={open}>
          <Icon name="search" size={icon} />
        </IconButton>
      ) : (
        <Focusable
          testID="header-search"
          accessibilityRole="button"
          accessibilityLabel={name}
          accessibilityHint={t("nav.searchHint")}
          accessibilityShowsLargeContentViewer
          accessibilityLargeContentTitle={name}
          onPress={open}
          style={{
            flex: 1,
            maxWidth: maxField,
            minHeight: minTarget,
            justifyContent: "center",
          }}
        >
          {/* Drawn as the website's field: a hairline edge, small corners, the paper's white. */}
          <View
            testID="header-search-field"
            style={{
              minHeight: 36,
              flexDirection: "row",
              alignItems: "center",
              gap: space.tight - 2,
              paddingHorizontal: space.close - 2,
              borderWidth: 1,
              borderColor: colors.ruleControl,
              borderRadius: 3,
              backgroundColor: colors.surfaceInput,
            }}
          >
            <Icon name="search" size={18} color={colors.inkFaint} />
            <Text
              testID="header-search-words"
              variant="meta"
              tone="faint"
              numberOfLines={1}
              maxFontSizeMultiplier={BAR_TEXT_MAX}
              style={{ flexShrink: 1 }}
            >
              {content === "full" ? full : short}
            </Text>
          </View>
        </Focusable>
      )}
    </View>
  );
}

/** The bell (E6): the red dot at its top right while a notification is unread. */
function Bell({ bell, icon }: { bell: BellState; icon: number }) {
  const t = useT();
  const { colors } = useTheme();
  const dot = Math.round(icon / 3);
  return (
    <IconButton
      testID="header-bell"
      buttonRef={bell.ref}
      label={t("bell.label")}
      hint={t(bell.open ? "bell.hintClose" : "bell.hint")}
      value={bell.unread > 0 ? t("bell.unread", { count: bell.unread }) : undefined}
      expanded={bell.open}
      onPress={bell.onToggle}
    >
      <View style={{ width: icon, height: icon }}>
        <Icon name="bell" size={icon} />
        {bell.unread > 0 ? (
          <View
            testID="header-bell-dot"
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              width: dot + 3,
              height: dot + 3,
              borderRadius: (dot + 3) / 2,
              borderWidth: 1.5,
              borderColor: colors.paper,
              backgroundColor: colors.destructive,
            }}
          />
        ) : null}
      </View>
    </IconButton>
  );
}

/**
 * The app bar on every screen (DESIGN-1.1 §2.4, 1.2 contract 2). Transparent while the page
 * is at its top; once content scrolls under it, Liquid Glass tinted with the paper (iOS 26+),
 * else the paper at 0.94 with a hairline (solid paper and the stronger rule with Reduce
 * Transparency or Increase Contrast). The change cross-fades (instant with Reduce Motion). On
 * a pushed screen the compact title fades in once the large title has scrolled away; it is
 * only drawn (the screen's heading already says it), never read twice.
 *
 * The screen reader meets the bar's controls in the order they are drawn: Back (or the X), the
 * lockup, then the bell or the search bar, then the menu.
 */
export function AppBar({
  mode = "tab",
  title,
  home = false,
  searchSection,
  bell,
  scrolled = false,
  compactTitle = false,
  onClose,
  onBack,
  backHint,
  backShown,
  headerAction,
  slot,
}: {
  mode?: AppBarMode;
  /** The compact title (pushed screens and modals). */
  title?: string;
  /** Explore's main page (the bell instead of the search bar). */
  home?: boolean;
  /** The section a search bar searches (Explore pages). */
  searchSection?: SectionKey;
  bell?: BellState;
  /** Content is under the bar. */
  scrolled?: boolean;
  /** The large title has scrolled away: the compact title shows. */
  compactTitle?: boolean;
  /** Close in a modal (default: back). */
  onClose?: () => void;
  /** What Back does (default: back in this tab's stack). */
  onBack?: () => void;
  /** Back's hint, when it does something else than go back (My Parish asks first). */
  backHint?: string;
  /** False: no Back (a tab's first page drawn as a pushed one). Default true. */
  backShown?: boolean;
  headerAction?: HeaderAction;
  /** Drawn at the top right (Complete, on a prayer opened from a reminder). */
  slot?: ReactNode;
}) {
  const { colors, minTarget } = useTheme();
  const t = useT();
  const router = useNav();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const reduceTransparency = useA11yFlag("reduceTransparency");
  const highContrast = useA11yFlag("highContrast");
  const padRegular = useIsPadRegular();
  const window = useWindowDimensions();
  const { fontScale } = window;
  const plan = appBarPlan({
    mode,
    home,
    back: backShown ?? true,
    action: Boolean(headerAction),
    slot: Boolean(slot),
  });
  const icon = Math.round(size.toolbar * 0.55 * Math.min(fontScale, ICON_MAX));
  const solid = reduceTransparency || highContrast;
  const [glass] = useState(() => glassAvailable());
  const useGlass = glass && !solid;

  // The bar's ground and the compact title cross-fade (160 ms, linear).
  const [ground] = useState(() => new Animated.Value(scrolled ? 1 : 0));
  const [named] = useState(() => new Animated.Value(compactTitle ? 1 : 0));
  // What the two sides of a pushed page's bar hold, measured (see `side` below).
  const [sides, setSides] = useState({ leading: 0, trailing: 0 });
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

  // A tab's first page (the lockup leads the bar): the header reports where its crucifix is,
  // each time the bar moves or changes size (src/shell/lockupFrame.ts noteHeaderLockup).
  const lockupMark = useRef<ViewRef>(null);
  const reports = plan.lockup && plan.leading === "none";
  const report = reports
    ? () => {
        const view = lockupMark.current as {
          measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
        } | null;
        if (typeof view?.measureInWindow !== "function") return;
        view.measureInWindow((x, y, width, height) =>
          noteHeaderLockup({ x, y, width, height }, window),
        );
      }
    : undefined;
  // A section's bar: the lockup keeps its wordmark only while the search bar has room.
  const [row, setRow] = useState(0);
  const searching = plan.trailing.includes("search");
  const wordmark =
    !searching ||
    padRegular ||
    searchKeepsWordmark({ row, target: minTarget, fontScale, back: plan.leading !== "none" });
  const onRow = (e: LayoutChangeEvent) => {
    if (searching) {
      const w = e.nativeEvent.layout.width;
      setRow((v) => (Math.abs(v - w) < 1 ? v : w));
    }
    report?.();
  };

  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")));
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

  const leading =
    plan.leading === "back" ? (
      <BackArrow onPress={back} icon={icon} hint={backHint} />
    ) : plan.leading === "menuClose" ? (
      <IconButton
        testID="header-menu-close"
        label={t("site:nav.menu.close")}
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      >
        <MorphIcon from="menu" to="close" size={icon} color={colors.ink} />
      </IconButton>
    ) : plan.leading === "close" ? (
      <TextButton testID="header-close" label={t("nav.close")} onPress={onClose ?? back} />
    ) : null;
  const trailing = plan.trailing.map((item) => {
    if (item === "bell") return bell ? <Bell key="bell" bell={bell} icon={icon} /> : null;
    if (item === "menu")
      return (
        <IconButton
          key="menu"
          testID="header-menu"
          label={t("site:nav.menu.open")}
          hint={t("menu.hint")}
          onPress={() => router.push("/menu")}
        >
          <MorphIcon from="menu" to="menu" size={icon} color={colors.ink} />
        </IconButton>
      );
    if (item === "slot") return <View key="slot">{slot}</View>;
    if (item === "action" && headerAction?.icon)
      return (
        <IconButton
          key="action"
          testID={headerAction.testID ?? "header-action"}
          label={headerAction.label}
          hint={headerAction.hint}
          onPress={headerAction.onPress}
        >
          <Icon name={headerAction.icon} size={icon} color={colors.ink} />
        </IconButton>
      );
    if (item === "action" && headerAction)
      return (
        <TextButton
          key="action"
          testID={headerAction.testID ?? "header-action"}
          label={headerAction.label}
          hint={headerAction.hint}
          onPress={headerAction.onPress}
        />
      );
    return null;
  });
  // Pushed pages: the title takes all the room between two equal sides (each as wide as the
  // wider of Back and the page's own buttons), so it stays centred and is cut only when two
  // lines cannot hold it (a parish's whole name, top and centre, as on its website). A side is
  // never narrower than what it holds (a minimum, not a width): a fixed width would squeeze a
  // worded button such as the session page's Complete to "C..", and measure it that small.
  const sideWidth = Math.max(sides.leading, sides.trailing, minTarget);
  const side = {
    minWidth: sideWidth,
    flexDirection: "row" as const,
    alignItems: "center" as const,
  };
  const measure = (which: "leading" | "trailing") => (e: LayoutChangeEvent) => {
    const w = Math.ceil(e.nativeEvent.layout.width);
    setSides((v) => (v[which] === w ? v : { ...v, [which]: w }));
  };

  return (
    <View
      testID="app-bar"
      onLayout={report}
      style={{
        paddingTop: top,
        paddingLeft: insets.left + LOCKUP.rowPadding,
        paddingRight: insets.right + space.hair,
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
      {plan.title ? (
        // Pushed pages and modals: the compact title centred between two equal sides.
        <View style={{ minHeight: minTarget, flexDirection: "row", alignItems: "center" }}>
          <View testID="app-bar-start" style={[side, { justifyContent: "flex-start" }]}>
            <View onLayout={measure("leading")} style={{ flexDirection: "row" }}>
              {leading}
            </View>
          </View>
          {title ? (
            <Animated.View
              testID="app-bar-title"
              style={{ opacity: named, flex: 1 }}
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
            >
              <Text
                variant="compactTitle"
                numberOfLines={2}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={BAR_TEXT_MAX}
                style={{ textAlign: "center" }}
              >
                {title}
              </Text>
            </Animated.View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <View testID="app-bar-end" style={[side, { justifyContent: "flex-end" }]}>
            <View onLayout={measure("trailing")} style={{ flexDirection: "row" }}>
              {trailing}
            </View>
          </View>
        </View>
      ) : (
        // Explore, the menu and the tabs' first pages: the lockup at the top left.
        <View
          testID="app-bar-row"
          onLayout={onRow}
          style={{ minHeight: minTarget, flexDirection: "row", alignItems: "center" }}
        >
          {leading}
          {plan.lockup ? (
            <AppBarLockup markRef={reports ? lockupMark : undefined} markAlone={!wordmark} />
          ) : null}
          {plan.trailing.includes("search") ? (
            <SearchBar
              section={searchSection}
              icon={icon}
              maxField={searchFieldMax(padRegular, windowClassFor(window.width))}
            />
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {trailing}
        </View>
      )}
    </View>
  );
}

/** A text button in the bar (Close, a page's action): the link colour, sentence case. */
function TextButton({
  testID,
  label,
  hint,
  onPress,
}: {
  testID: string;
  label: string;
  hint?: string;
  onPress: () => void;
}) {
  const { minTarget } = useTheme();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      onPress={onPress}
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
        {label}
      </Text>
    </Focusable>
  );
}

/** The bar's height on this device (the safe area's top and the row), for what sits under it. */
export function appBarHeight(insetsTop: number): number {
  return insetsTop + LOCKUP.row[Platform.OS === "android" ? "android" : "ios"];
}
