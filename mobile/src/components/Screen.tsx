import { useFocusEffect } from "expo-router";
import {
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import {
  AccessibilityInfo,
  FlatList,
  Platform,
  ScrollView,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from "react-native";

import {
  returnTargetOnLeave,
  ScreenFocusContext,
  useReduceMotion,
  type PressNote,
  type ScreenFocus,
  type ViewRef,
} from "@/a11y";
import { useNav } from "@/routes/nav";
import { useShellChrome } from "@/shell/chrome";
import { useTheme, useWindowClass } from "@/theme";
import { useSafeInsets } from "@/theme/layout";
import { layout, space } from "@/theme/tokens";
import { AnchorContext, type Anchors } from "./anchors";
import { AppBar } from "./AppBar";
import { Columns, columnsShown, type ColumnsSpec } from "./Columns";
import { NowPraying, useNowPrayingVisible } from "./NowPraying";
import { Paper } from "./Paper";
import { Text } from "./Text";

/**
 * The page's column: the whole width of a phone; on a wide screen (iPad, a tablet) the
 * website's 736 pt column (.vf-column), centred, with the paper still reaching the edges.
 */
export const COLUMN = { width: "100%", maxWidth: layout.column, alignSelf: "center" } as const;
/** A screen with two panes on a wide window keeps this wider column. */
export const WIDE_COLUMN = { width: "100%", maxWidth: layout.wide, alignSelf: "center" } as const;
/** A page to read (a prayer, a saint): lines never run wider than 680 pt. */
export const READING_COLUMN = {
  width: "100%",
  maxWidth: layout.reading,
  alignSelf: "center",
} as const;

/**
 * Pure and tested: where the page's column stands in a screen whose left and right edges are
 * covered (the iPad sidebar, a landscape cut-out): centred in what is left, never wider than
 * `maxWidth`, never under the cover. `screenWidth` is the screen's own width (on an Android
 * tablet, beside the rail).
 */
export function columnFrame(
  screenWidth: number,
  insets: { left: number; right: number },
  maxWidth: number,
): { width: number; marginLeft: number } {
  const available = Math.max(0, screenWidth - insets.left - insets.right);
  const width = Math.min(maxWidth, available);
  return { width, marginLeft: insets.left + Math.round((available - width) / 2) };
}

/**
 * A long list drawn by the screen itself (virtualized: only the rows near the screen are
 * kept drawn), under the screen's title and whatever `children` put above it.
 */
export type ScreenList<T> = {
  data: readonly T[];
  renderItem: (item: T, index: number) => ReactElement | null;
  keyExtractor: (item: T, index: number) => string;
  /** Drawn after the last row (counts, Show more). */
  footer?: ReactNode;
  /** Space between rows (cards); rows between hairlines need none. */
  gap?: number;
  /**
   * Cards side by side on a wide window (1 on phones): the rows are read row by row, left
   * to right, as they are drawn.
   */
  numColumns?: number;
};

/** The heading is focused this long after a screen appears (DESIGN-1.1 §9.1-4). */
export const HEADING_FOCUS_MS = 450;
/** How far content must scroll before the bar takes its ground. */
const SCROLLED_AT = 2;

/** The screen's focus helpers, for a component drawn inside a Screen. */
export function useScreenFocus(): ScreenFocus | null {
  return use(ScreenFocusContext);
}

/**
 * The same helpers for the component that draws the Screen itself (Profile, after Log out
 * or Delete account): pass it as Screen's `handle`, then `handle.focusHeading()`.
 */
export type ScreenHandle = {
  /** Puts the screen reader on the heading after `delayMs` (450 ms). Returns a cancel. */
  focusHeading: (delayMs?: number) => () => void;
  /** Set by the Screen it is given to. */
  attach: (focus: ScreenFocus | null) => void;
};

export function useScreenHandle(): ScreenHandle {
  const [handle] = useState<ScreenHandle>(() => {
    let attached: ScreenFocus | null = null;
    return {
      focusHeading: (delayMs?: number) => attached?.focusHeading(delayMs) ?? (() => undefined),
      attach: (focus) => {
        attached = focus;
      },
    };
  });
  return handle;
}

/**
 * Moves the screen reader to the first of `refs` still drawn when the delay is over (the
 * element that was pressed, else the heading).
 */
function focusFirstDrawn(refs: (RefObject<ViewRef | null> | null)[], delayMs: number): () => void {
  const id = setTimeout(() => {
    for (const r of refs) {
      const node = r?.current;
      if (node) {
        AccessibilityInfo.sendAccessibilityEvent(node, "focus");
        return;
      }
    }
  }, delayMs);
  return () => clearTimeout(id);
}

export type ScreenProps<T = unknown> = {
  title: string;
  /** A test id for the lede (a sentence other code or tests look for). */
  ledeTestID?: string;
  /** When this changes (another page of a list), the screen scrolls back to its top. */
  scrollTopKey?: string | number;
  /**
   * The title is a stand-in ("Loading") until the page's own arrives; when it does, the
   * screen reader is moved to the heading again so the page is named.
   */
  titlePending?: boolean;
  lede?: string;
  /** "modal": the account screens (Close on the left, no search). */
  header?: "tab" | "stack" | "modal" | "none";
  /**
   * 1.2 contract (stream A draws it; typed here by stream E so its pages compile): on
   * `header="stack"`, what the back arrow does instead of going back (the My Parish website's
   * "change or remove" question), and whether the arrow shows on a tab's first page.
   */
  onBack?: () => void;
  backShown?: boolean;
  /** 1.2 contract (stream A): a trailing action in a stack header. */
  headerAction?: { label: string; onPress: () => void; testID?: string; hint?: string };
  /** "center" for hubs, lists and forms; "start" for a page to read. */
  align?: "center" | "start";
  /** "fill": no ScrollView; the body fills the screen at full width (the header stays). */
  scroll?: boolean | "fill";
  /** The focus target when the screen draws no title (required with scroll="fill"). */
  headingRef?: RefObject<ViewRef | null>;
  /** The title is not drawn (another element is the heading: give it as headingRef). */
  titleHidden?: boolean;
  /** The tab roots' large title (Cormorant SemiBold 34, centred); default on tab roots. */
  largeTitle?: boolean;
  /** Two panes on a wide window (multiColumn), else one after the other. */
  columns?: ColumnsSpec;
  /** Drawn first, above the title (Profile's photo). */
  hero?: ReactNode;
  /** Full width, after the columns. */
  footer?: ReactNode;
  children?: ReactNode;
  titleLang?: string;
  refreshControl?: ScrollViewProps["refreshControl"];
  list?: ScreenList<T>;
  testID?: string;
  /**
   * Back brings the screen reader to the element that was pressed (default). Off for a screen
   * whose heading must take the focus each time (the welcome).
   */
  returnFocus?: boolean;
  /** Close in a modal (default: back); also VoiceOver's escape (two-finger Z). */
  onClose?: () => void;
  /** The focus helpers for the component that draws this Screen (useScreenHandle). */
  handle?: ScreenHandle;
  /**
   * A grid of cards (the Prayers hub, a list of novenas): on a wide window the content takes
   * the wide column (1080) instead of the reading column (736).
   */
  wide?: boolean;
  /** A page to read (an item page): the 680 pt reading column on a wide window. */
  reading?: boolean;
};

/**
 * Every screen: the paper ground, the app bar, a large serif title that is the screen's
 * heading (the screen reader lands on it whenever the screen appears), then content.
 *
 * Hubs, lists and forms centre their title and lede, as the website's page openings do
 * (.vf-page-hero); a page to read (a prayer, a saint, the Agreement) sets them to the left,
 * as the website's detail pages (.vf-detail-header).
 *
 * 1.1 (DESIGN-1.1 §2.4, §4, §9.1-4):
 * - the app bar is transparent at the top and takes its ground once content scrolls under
 *   it; on a pushed screen its compact title fades in when the large title scrolls away;
 * - `header="modal"` puts Close on the left; Android tablets' tab roots draw no bar (the rail
 *   carries the lockup), so the title is the first thing;
 * - `columns` are two panes when the window is wide enough and the text not too large;
 * - after any navigation the heading is focused at 450 ms; when the screen comes back after a
 *   press opened another page, the pressed element is focused instead (Back keeps your place);
 * - the Now praying bar is the screen's own last row while a prayer is under way elsewhere
 *   (Android, iOS < 26; on iOS 26 the tab bar's accessory carries it);
 * - the content keeps clear of what covers the window's sides (the iPad sidebar in
 *   landscape), as the bar does, and its column is centred in what is left;
 * - a pushed screen or a modal goes back with VoiceOver's escape (two-finger Z), as its Back
 *   or Close does (the system's own header, which would answer it, is hidden).
 */
export function Screen<T = unknown>({
  title,
  lede,
  header = "tab",
  align = "center",
  scroll = true,
  children,
  titleLang,
  titlePending = false,
  refreshControl,
  scrollTopKey,
  list,
  ledeTestID,
  testID,
  headingRef,
  titleHidden = false,
  largeTitle,
  columns,
  hero,
  footer,
  returnFocus = true,
  onClose,
  handle,
  wide = false,
  reading = false,
}: ScreenProps<T>) {
  const titleRef = useRef<ViewRef>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const listRef = useRef<FlatList<T>>(null);
  const contentRef = useRef<ViewRef>(null);
  const insets = useSafeInsets();
  const router = useNav();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const chrome = useShellChrome();
  const { windowClass, multiColumn } = useWindowClass();
  // The screen's own width (an Android tablet's screen stands beside the rail); until it is
  // measured, the column is placed by percentages as before.
  const [screenWidth, setScreenWidth] = useState(0);
  const onRootLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setScreenWidth((v) => (Math.abs(v - w) < 0.5 ? v : w));
  }, []);
  const nowPraying = useNowPrayingVisible();
  const focused = useRef(false);
  const focusTarget = headingRef ?? titleRef;

  // Back keeps your place: the element pressed just before the screen was left.
  const lastPress = useRef<PressNote | null>(null);
  const returnTo = useRef<RefObject<ViewRef | null> | null>(null);
  const screenFocus = useMemo<ScreenFocus>(
    () => ({
      notePress: (ref) => {
        lastPress.current = { ref, at: Date.now() };
      },
      focusHeading: (delayMs = HEADING_FOCUS_MS) => focusFirstDrawn([focusTarget], delayMs),
    }),
    [focusTarget],
  );
  useEffect(() => {
    handle?.attach(screenFocus);
    return () => handle?.attach(null);
  }, [handle, screenFocus]);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      const back = returnFocus ? returnTo.current : null;
      returnTo.current = null;
      lastPress.current = null;
      const cancel = focusFirstDrawn([back, focusTarget], HEADING_FOCUS_MS);
      return () => {
        focused.current = false;
        cancel();
        returnTo.current = returnTargetOnLeave(lastPress.current, Date.now());
      };
    }, [focusTarget, returnFocus]),
  );
  const lastTopKey = useRef(scrollTopKey);
  useEffect(() => {
    if (lastTopKey.current === scrollTopKey) return;
    lastTopKey.current = scrollTopKey;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [scrollTopKey]);
  const wasPending = useRef(titlePending);
  useEffect(() => {
    const named = wasPending.current && !titlePending;
    wasPending.current = titlePending;
    if (!named || !focused.current) return undefined;
    return focusFirstDrawn([focusTarget], 250);
  }, [titlePending, focusTarget]);
  const anchors = useMemo<Anchors>(() => {
    const nodes = new Map<string, React.RefObject<ViewRef | null>>();
    return {
      register: (id, ref) => {
        nodes.set(id, ref);
        return () => {
          if (nodes.get(id) === ref) nodes.delete(id);
        };
      },
      jumpTo: (id) => {
        const ref = nodes.get(id);
        const node = ref?.current;
        const content = contentRef.current;
        if (!ref || !node) return false;
        try {
          if (content) {
            node.measureLayout(content, (_x, y) =>
              scrollRef.current?.scrollTo({
                y: Math.max(0, y - space.close),
                animated: !reduceMotion,
              }),
            );
          }
        } catch {
          // Measuring can fail while a layout is in flight; focus still moves.
        }
        focusFirstDrawn([ref], 250);
        return true;
      },
    };
  }, [reduceMotion]);

  // The bar's ground and compact title follow the scroll (state changes only when they flip).
  const fill = scroll === "fill";
  const [scrolled, setScrolled] = useState(false);
  const [compact, setCompact] = useState(false);
  const titleBottom = useRef(Number.POSITIVE_INFINITY);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const s = y > SCROLLED_AT;
    const c = y > titleBottom.current;
    setScrolled((v) => (v === s ? v : s));
    setCompact((v) => (v === c ? v : c));
  }, []);
  const onTitleLayout = useCallback((e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    titleBottom.current = y + height - space.close;
  }, []);

  const centred = align === "center";
  const large = largeTitle ?? header === "tab";
  // Centred lines are balanced, so a last line of one word does not look like a mistake
  // (Android balances; iOS pushes a lone word back to the line before).
  const balance = centred
    ? ({
        textAlign: "center",
        textBreakStrategy: "balanced",
        lineBreakStrategyIOS: "push-out",
      } as const)
    : null;
  const heading =
    titleHidden || fill ? null : (
      <View
        onLayout={onTitleLayout}
        style={{
          paddingHorizontal: space.gutter,
          paddingTop: large ? space.close : space.wide,
          paddingBottom: space.close,
          gap: space.tight,
        }}
      >
        <View
          ref={titleRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={title}
          testID="screen-title"
        >
          <Text
            variant={large ? "largeTitle" : "pageTitle"}
            lang={titleLang}
            style={balance ? { textAlign: balance.textAlign } : undefined}
            textBreakStrategy={balance?.textBreakStrategy}
            lineBreakStrategyIOS={balance?.lineBreakStrategyIOS}
          >
            {title}
          </Text>
        </View>
        {lede ? (
          <Text
            variant="lede"
            tone="soft"
            testID={ledeTestID}
            style={balance ? { textAlign: balance.textAlign } : undefined}
            textBreakStrategy={balance?.textBreakStrategy}
            lineBreakStrategyIOS={balance?.lineBreakStrategyIOS}
          >
            {lede}
          </Text>
        ) : null}
      </View>
    );

  const twoPanes = columns ? columnsShown(windowClass, multiColumn, columns.minClass) : false;
  const columnMax =
    twoPanes || (wide && multiColumn) ? layout.wide : reading ? layout.reading : layout.column;
  const column =
    screenWidth > 0
      ? columnFrame(screenWidth, insets, columnMax)
      : ({ width: "100%", maxWidth: columnMax, alignSelf: "center" } as const);
  const head = (
    <>
      {hero}
      {heading}
      {children}
      {columns ? <Columns spec={columns} fill={fill} /> : null}
    </>
  );

  const gap = list?.gap ?? 0;
  const numColumns = Math.max(1, list?.numColumns ?? 1);
  const separator = useMemo(
    () => (gap ? () => <View style={{ height: gap }} /> : undefined),
    [gap],
  );

  const ios = Platform.OS === "ios";
  const scrollProps = {
    // iOS: the system adds the floating tab bar (and the home indicator) under the content,
    // so the last row is reachable above the glass; elsewhere the safe area is added here.
    contentInsetAdjustmentBehavior: "automatic" as const,
    contentContainerStyle: [{ paddingBottom: (ios ? 0 : insets.bottom) + space.section }, column],
    keyboardShouldPersistTaps: "handled" as const,
    keyboardDismissMode: "on-drag" as const,
    automaticallyAdjustKeyboardInsets: true,
    refreshControl,
    onScroll,
    scrollEventThrottle: 32,
  };

  const appBar =
    header !== "none" ? (
      <AppBar
        mode={header}
        title={title}
        scrolled={fill || scrolled}
        compactTitle={header !== "tab" && compact}
        onClose={onClose}
      />
    ) : null;
  // Android tablets' tab roots have no bar (the rail carries the lockup): the safe area is
  // then the screen's own.
  const barless = header === "none" || (header === "tab" && chrome.brandInRail);
  const showNowPraying = nowPraying && !chrome.tabAccessory && header !== "modal";
  // VoiceOver's escape does what the bar's Close (a modal) or Back (a pushed screen) does.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const escape = header === "modal" ? (onClose ?? goBack) : header === "stack" ? goBack : undefined;

  return (
    <ScreenFocusContext value={screenFocus}>
      <AnchorContext value={anchors}>
        <View
          style={{ flex: 1, paddingTop: barless && header !== "none" ? insets.top : 0 }}
          testID={testID}
          onAccessibilityEscape={escape}
          onLayout={onRootLayout}
        >
          <Paper />
          {appBar}
          {list ? (
            <FlatList
              key={`columns-${numColumns}`}
              ref={listRef}
              {...scrollProps}
              data={list.data}
              keyExtractor={list.keyExtractor}
              numColumns={numColumns}
              columnWrapperStyle={
                numColumns > 1 ? { gap: space.close, paddingHorizontal: space.gutter } : undefined
              }
              renderItem={({ item, index }) =>
                numColumns > 1 ? (
                  <View style={{ flex: 1 / numColumns, minWidth: 0 }}>
                    {list.renderItem(item, index)}
                  </View>
                ) : (
                  list.renderItem(item, index)
                )
              }
              ListHeaderComponent={
                <View ref={contentRef} collapsable={false}>
                  {head}
                </View>
              }
              ListFooterComponent={
                list.footer || footer ? (
                  <>
                    {list.footer}
                    {footer}
                  </>
                ) : undefined
              }
              ItemSeparatorComponent={separator}
              // The first page (30 rows) is drawn whole, as before the list was virtualized, so
              // the screen reader finds every row of it; further pages are kept drawn many
              // screens ahead (no clipped subviews: those would hide rows from TalkBack).
              initialNumToRender={30}
              maxToRenderPerBatch={20}
              windowSize={21}
            />
          ) : fill ? (
            <View style={{ flex: 1, paddingLeft: insets.left, paddingRight: insets.right }}>
              {head}
              {footer}
            </View>
          ) : scroll ? (
            <ScrollView ref={scrollRef} {...scrollProps}>
              <View ref={contentRef} collapsable={false}>
                {head}
                {footer}
              </View>
            </ScrollView>
          ) : (
            <View style={[{ flex: 1 }, column]}>
              {head}
              {footer}
            </View>
          )}
          {showNowPraying ? <NowPraying placement="bar" /> : null}
          {barless && header === "tab" ? (
            // Android tablets' tab roots (no bar): once content scrolls under the status bar,
            // a strip of the bar's scrolled look (paper at 0.94 and its hairline) gives the cut
            // an edge, as the bar's own ground does elsewhere.
            <View
              pointerEvents="none"
              aria-hidden
              importantForAccessibility="no-hide-descendants"
              testID="status-strip"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: insets.top,
                opacity: scrolled ? 1 : 0,
                backgroundColor: colors.barSolid,
                borderBottomWidth: 1,
                borderBottomColor: colors.rule,
              }}
            />
          ) : null}
        </View>
      </AnchorContext>
    </ScreenFocusContext>
  );
}
