import { useFocusEffect, useLocalSearchParams, useSegments } from "expo-router";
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
  FlatList,
  Keyboard,
  Platform,
  ScrollView,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from "react-native";

import {
  comesToFront,
  createNaming,
  focusScreenReaderOn,
  HEADING_FOCUS_MS,
  moveCursor,
  NAMED_AT_ONCE_MS,
  returnTargetOnLeave,
  ScreenFocusContext,
  useReduceMotion,
  useVoiceFor,
  type PressNote,
  type ScreenFocus,
  type ViewRef,
} from "@/a11y";
import type { SectionKey } from "@/api/types";
import { NotificationsPanel } from "@/explore/NotificationsPanel";
import { inboxHref, openInboxEntry } from "@/inbox/open";
import { SessionCompleteButton } from "@/inbox/SessionComplete";
import { useInbox, type InboxEntry } from "@/inbox/store";
import { useUnreadToPray } from "@/inbox/visible";
import { useAskedOver } from "@/onboarding/plan";
import { currentTab, isTabRoot, SESSION_PARAM, useNav } from "@/routes/nav";
import { useShellChrome } from "@/shell/chrome";
import { useWindowClass } from "@/theme";
import { useSafeInsets } from "@/theme/layout";
import { layout, space } from "@/theme/tokens";
import { AnchorContext, behindKeyboard, type Anchors } from "./anchors";
import { bringIntoView, LAND_MS } from "./landing";
import { playerAnchor, playerLandingAsked, playerLandingTaken } from "./playerLanding";
import { OfflineLine, type OfflineWords } from "@/offline/OfflineLine";
import { AppBar, type AppBarMode, type BellState, type HeaderAction } from "./AppBar";
import { Columns, columnsShown, type ColumnsSpec } from "./Columns";
import { NowPraying, useNowPrayingVisible } from "./NowPraying";
import { useKeyboardLift } from "./keyboardRoom";
import { bandOf, PageBandContext, type PageBand } from "./pageBand";
import { Paper } from "./Paper";
import { Text } from "./Text";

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

/** A reminder's id in `?session=` (1.2 contract 2), as the scheduler writes it. */
const SESSION_ID = /^[A-Za-z0-9_-]{1,64}$/;

type Params = Record<string, string | string[] | undefined>;
/** The page's own route params; none where the Screen is drawn outside a route (a unit test). */
const usePageParams: () => Params =
  typeof useLocalSearchParams === "function" ? () => useLocalSearchParams() as Params : () => ({});

/** The bars that belong to Explore alone (its pages and the ≡ menu's own pages). */
const EXPLORE_BARS: ReadonlySet<string> = new Set(["explore", "menu", "menuGroup"]);

/**
 * Pure and tested: the bar a page gets (1.2 contract 2). A prayer opened from a reminder
 * (`?session=`) is a pushed page with Complete, whatever it asked for; an Explore page opened
 * in another tab (My Content, Profile, My Parish) is a pushed page of that tab, with Back.
 */
export function barModeFor(
  header: NonNullable<ScreenProps["header"]>,
  opts: { session: boolean; tab: string | null },
): AppBarMode | "none" {
  if (header === "none" || header === "modal") return header;
  if (opts.session) return "stack";
  if (EXPLORE_BARS.has(header) && opts.tab && opts.tab !== "(explore)") return "stack";
  return header;
}

/** How far content must scroll before the bar takes its ground. */
const SCROLLED_AT = 2;

/** A screen `away`: over the page in front, the same size, and never drawn. */
const AWAY = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, opacity: 0 } as const;
/**
 * 1.5.1 round 2: a screen `behind`, under the page in front, the same size: drawn (the page in front
 * covers it, and takes every touch) and in a screen reader's reach as it is.
 *
 * Round 3 (Android device R2-1): only its place changes, nothing else on its root. A prop that
 * makes a view hold its own children on Android (no touches, hidden, see-through, a z-index…:
 * what React Native's new renderer calls a stacking context) takes every view under it out and
 * puts it back in that view. TalkBack's cursor, on the heading under the card, went with it for a
 * moment: TalkBack put it back by itself and said the heading again, over a prayer.
 */
const BEHIND = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;
/** …and out of reach: no touch reaches it, and no screen reader (VoiceOver, TalkBack). */
const OUT_OF_REACH = {
  pointerEvents: "none",
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

/**
 * Round 7 (iOS final F5): the Pray along box of the prayer `key` among a page's anchors, as a
 * place read when it is asked for (a page that comes new draws its player once its words are
 * there); null when no player is asked for, or this page holds none and has come before.
 */
export function playerOf(
  key: string | null,
  anchors: ReadonlyMap<string, RefObject<ViewRef | null>>,
  comesNew: boolean,
): RefObject<ViewRef | null> | null {
  if (key === null) return null;
  const id = playerAnchor(key);
  if (!comesNew && !anchors.has(id)) return null;
  return {
    get current() {
      return anchors.get(id)?.current ?? null;
    },
    set current(_v: ViewRef | null) {
      // Read only: the box is its own place.
    },
  };
}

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
  /** The last press (or `ref`) opens the page that comes now (ScreenFocus.keepPress). */
  keepPress: (ref?: RefObject<ViewRef | null>) => void;
  /** Set by the Screen it is given to. */
  attach: (focus: ScreenFocus | null) => void;
};

export function useScreenHandle(): ScreenHandle {
  const [handle] = useState<ScreenHandle>(() => {
    let attached: ScreenFocus | null = null;
    return {
      focusHeading: (delayMs?: number) => attached?.focusHeading(delayMs) ?? (() => undefined),
      keepPress: (ref) => attached?.keepPress?.(ref),
      attach: (focus) => {
        attached = focus;
      },
    };
  });
  return handle;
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
  /**
   * 1.2 contract 2. "explore": Explore's pages (the lockup; the bell on the main page, a search
   * bar elsewhere; the ≡ menu; Back when the page is not the main page). "menu": the bookshelf
   * menu's first page (the X). "menuGroup" (1.3.1 M2): a content type's page in the menu (Back,
   * the lockup, the search icon). "tab": the other tabs' first pages (the lockup at the top
   * left). "stack": pushed pages in the other tabs (Back). "modal": the account screens (Close
   * on the left). An Explore page opened in another tab, and any page opened from a reminder
   * (`?session=<id>`), is drawn as "stack" (the latter with Complete at the top right).
   */
  header?: "explore" | "menu" | "menuGroup" | "tab" | "stack" | "modal" | "none";
  /** Explore and menuGroup: the section the header's search bar searches ("Search Prayers"). */
  searchSection?: SectionKey;
  /** Explore's main page: the bell (and its panel) instead of the search bar. */
  home?: boolean;
  /** "stack": what Back does (default: back in this tab). Also VoiceOver's escape. */
  onBack?: () => void;
  /** "stack": Back's hint, when `onBack` does something else than go back. */
  backHint?: string;
  /** "stack": Back even on a tab's first page (default: Back everywhere but a tab's first page). */
  backShown?: boolean;
  /** "stack" and "tab": a text button at the top right. */
  headerAction?: HeaderAction;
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
   * 1.5 review (PARISH-1): drawn out of sight and out of reach, over the page in front: nobody
   * sees it, touches it or reads it, and it names nothing. Once `away` is false it comes as any
   * screen comes (the screen reader is put on its heading), and what it holds is the same (the
   * Parish tab's site, loaded out of sight, comes in the card's place without loading again).
   */
  away?: boolean;
  /**
   * 1.5.1 round 2 (Android device F1): left under the page in front (drawn first, the same size)
   * and in a screen reader's reach as it is, so a cursor that stood on it stays there and says
   * nothing. TalkBack, whose node goes, puts its cursor somewhere by itself and says it ("Via
   * Fidei, Home. Button"): over a prayer, while the page that came in its place waits to be
   * named. Not in front: it names nothing and says nothing, and the page in front takes every
   * touch; it has no Back (round 3). Once it is no longer `behind`, it comes in front as any
   * screen does (named).
   */
  behind?: boolean;
  /**
   * 1.5 round 4 (Pixel F8): named sooner as it comes (NAMED_AT_ONCE_MS, not HEADING_FOCUS_MS).
   * For a page that came in another tab because a box was pressed on the page before it (Set as
   * my parish): the screen reader's cursor went with that page, and TalkBack puts its own on the
   * first thing it finds (the header's Back) before a page is named the usual way. As it was when
   * the page came in front: a change while it stays in front names nothing again. Round 3: with
   * `headingComing`, nothing of the app is in TalkBack's reach until the heading has come
   * (naming.ts `cursorGone`), so it says nothing while the page waits for it.
   */
  namedAtOnce?: boolean;
  /**
   * 1.5.1 (lane parish): the page comes in front by itself, not as the member opened it (My
   * Parish's card, in the place of a site that failed while nobody touched the tab). While a
   * prayer is said aloud it is drawn only, not named (nothing said, the screen reader not moved),
   * and it is named once the prayer pauses or ends, if it is still in front (naming.ts
   * `byItself`). Only as the page first comes in front: come back to later, it is named as any
   * page is. Pages the member opens never set it.
   */
  cameByItself?: boolean;
  /**
   * 1.5 round 4, round 2: the heading drawn now only stands in for the page's own, which comes in
   * another place once what the page shows has come (the Parish tab while its parish's details
   * load: the site's heading takes the stand-in's place). The page is not named on the stand-in
   * as it comes: the screen reader is put on the heading once it is there, as soon as it is drawn
   * (and never sooner than the page would have been named), one move; after HEADING_WAIT_MAX_MS
   * on the stand-in, and on the heading again when it comes (naming.ts `came`).
   */
  headingComing?: boolean;
  /**
   * 1.5 round 5 (lane bell): what the screen reader is put on, in the heading's place, as the page
   * comes in front (a bell row's own card on Saved › Prayers & Devotions, src/inbox/open.ts
   * `cardHref`): one move, as the heading's would be, once for each `landOn` given (a page shown
   * again for another ask is given a new one). When it is not there by then (its reminder was
   * removed), the heading. Back on the page later, as any page. Round 5 repair: the card is
   * brought into the list's view first (landing.ts), and stands for the heading only once it has
   * been measured there; out of view by the move (TalkBack takes no focus on a view out of
   * sight), the heading is the reader's place, so the page is always named. Round 7 (Android
   * final N2): `inset`, how far the place stands inside its card's top edge (an EntryCard's
   * padding and rule): the card's own edge is brought to the view's top margin, not the place.
   */
  landOn?: RefObject<ViewRef | null> & { inset?: number };
  /** The row of `list.data` that holds `landOn`'s card (asked of the list while it is not drawn). */
  landIndex?: number;
  /**
   * 1.5 round 6: what the page shows may still give way at once to another page in its place (the
   * Parish tab's site, until its first page is on screen: a site that fails at once is followed by
   * the card, which is named). The page is named once it has settled (false again), as soon as
   * its heading is drawn and never sooner than it would have been named; after
   * HEADING_WAIT_MAX_MS at most (naming.ts `settling`). A page that goes before then is never
   * named, so its name is never cut off by the next page's.
   */
  settling?: boolean;
  /**
   * A grid of cards (the Prayers hub, a list of novenas): on a wide window the content takes
   * the wide column (1080) instead of the reading column (736).
   */
  wide?: boolean;
  /** A page to read (an item page): the 680 pt reading column on a wide window. */
  reading?: boolean;
  /**
   * What the line under the bar says while the phone is offline (src/offline/OfflineLine.tsx):
   * "saved" (the default) where the page shows saved copies, "connect" where it shows none.
   */
  offline?: OfflineWords;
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
 * - `header="modal"` puts Close on the left; 1.2: every screen draws its own bar on every
 *   device (the Android rail carries only the tabs), Explore's with the lockup, the bell or a
 *   search bar, and the ≡ menu (contract 2);
 * - `columns` are two panes when the window is wide enough and the text not too large;
 * - after any navigation the heading is focused at 450 ms; when the screen comes back after a
 *   press opened another page, the pressed element is focused instead (Back keeps your place);
 * - what the page has to say as it opens is said after that, whole (naming.ts);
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
  away = false,
  behind = false,
  namedAtOnce = false,
  cameByItself = false,
  headingComing = false,
  landOn,
  landIndex,
  settling = false,
  wide = false,
  reading = false,
  offline,
  searchSection,
  home = false,
  onBack,
  backHint,
  backShown,
  headerAction,
}: ScreenProps<T>) {
  const titleRef = useRef<ViewRef>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const listRef = useRef<FlatList<T>>(null);
  /** How far the page is scrolled. */
  const at = useRef(0);
  const contentRef = useRef<ViewRef>(null);
  const insets = useSafeInsets();
  const router = useNav();
  const reduceMotion = useReduceMotion();
  const voice = useVoiceFor();
  const chrome = useShellChrome();
  const { windowClass, multiColumn } = useWindowClass();
  // The screen's own width (an Android tablet's screen stands beside the rail); until it is
  // measured, the column is placed by percentages as before.
  const [screenWidth, setScreenWidth] = useState(0);
  // Android: the page ends at the keyboard's top while it is up (1.5 round 5, tablet F4).
  const keyboard = useKeyboardLift(insets.bottom);
  const noteHeight = keyboard.noteHeight;
  const onRootLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width: w, height } = e.nativeEvent.layout;
      setScreenWidth((v) => (Math.abs(v - w) < 0.5 ? v : w));
      noteHeight(height);
    },
    [noteHeight],
  );
  // 1.5 round 5: where the page's room stands across the window, for the sheets and cards it
  // opens over the whole window to centre on (pageBand.tsx).
  const rootRef = useRef<ViewRef>(null);
  const pageBand = useCallback<PageBand>(
    (then) => {
      try {
        rootRef.current?.measureInWindow((x, _y, width) => {
          if (width > 0) then(bandOf({ x, width }, insets));
        });
      } catch {
        // Not measurable now (a layout in flight): the window's middle, as before.
      }
    },
    [insets],
  );
  const nowPraying = useNowPrayingVisible();
  const segments = useSegments() as readonly string[];
  const params = usePageParams();
  const sessionParam = params[SESSION_PARAM];
  const session =
    typeof sessionParam === "string" && SESSION_ID.test(sessionParam) ? sessionParam : null;
  const mode = barModeFor(header, { session: session !== null, tab: currentTab(segments) });
  const tabRoot = isTabRoot(segments);
  // 1.5.1 round 3 (Android device R2-5): a screen `behind` has no Back, which a screen reader
  // reached from its heading (double-tapped, the parish's asked to change or remove it, over a
  // prayer). Left out, not hidden: hiding the bar would take its views out and put them back (see
  // BEHIND), next to the heading TalkBack stands on.
  const showBack = (backShown ?? !tabRoot) && !behind;
  // The bell's panel (Explore's main page only, E6).
  const bellShown = mode === "explore" && home;
  // 1.5: its red dot counts only what is still to pray (a prayer marked prayed leaves the bell).
  const unread = useUnreadToPray();
  // What the panel showed while open (1.5 review, INBOX-2): read once it closes, and nothing
  // else (an entry whose prayer was marked prayed is not shown, so not read).
  const shownInBell = useRef(new Set<string>());
  const noteShownInBell = useCallback((ids: readonly string[]) => {
    for (const id of ids) shownInBell.current.add(id);
  }, []);
  const markShownRead = useCallback(() => {
    const seen = [...shownInBell.current];
    shownInBell.current.clear();
    if (seen.length) useInbox.getState().markSeen(seen);
  }, []);
  const [bellOpen, setBellOpen] = useState(false);
  const bellOpenRef = useRef(false);
  useEffect(() => {
    bellOpenRef.current = bellOpen;
  }, [bellOpen]);
  const bellRef = useRef<ViewRef>(null);
  const [barBottom, setBarBottom] = useState(0);
  const focusTarget = headingRef ?? titleRef;

  // The page is named first; what else it has to say comes after that.
  const [naming] = useState(createNaming);
  useEffect(() => naming.title(title), [naming, title]);

  // Back keeps your place: the element pressed just before the screen was left.
  const lastPress = useRef<PressNote | null>(null);
  const returnTo = useRef<RefObject<ViewRef | null> | null>(null);
  const screenFocus = useMemo<ScreenFocus>(
    () => ({
      notePress: (ref) => {
        lastPress.current = { ref, at: Date.now() };
      },
      keepPress: (ref = lastPress.current?.ref) => {
        if (ref) lastPress.current = { ref, at: Date.now() };
      },
      focusHeading: (delayMs = HEADING_FOCUS_MS) => naming.focus(focusTarget, delayMs),
      whileShown: naming.whileShown,
      inFront: naming.inFront,
    }),
    [focusTarget, naming],
  );
  useEffect(() => {
    handle?.attach(screenFocus);
    return () => handle?.attach(null);
  }, [handle, screenFocus]);
  // While a question of the first entry stands over the page, the question has the screen
  // reader; the page is named once the last one has been answered.
  const asked = useAskedOver(segments);
  // Read as the page comes in front (kept up to date before the focus effect below runs).
  const atOnce = useRef(namedAtOnce);
  // Put on `landOn` once for each ask (a new `landOn`), as the page comes in front.
  const landed = useRef<RefObject<ViewRef | null> | undefined>(undefined);
  const coming = useRef(headingComing);
  const landRow = useRef(landIndex);
  // The page's anchors (the "On this page" links' targets, each Pray along box: playerLanding.ts).
  const [anchorNodes] = useState(() => new Map<string, RefObject<ViewRef | null>>());
  /** Whether the page has come in front before (round 7: a page that comes new may land late). */
  const cameBefore = useRef(false);
  const unsettled = useRef(settling);
  const byItself = useRef(cameByItself);
  useEffect(() => {
    atOnce.current = namedAtOnce;
    coming.current = headingComing;
    landRow.current = landIndex;
    unsettled.current = settling;
    byItself.current = cameByItself;
  }, [namedAtOnce, headingComing, landIndex, settling, cameByItself]);
  // The card to land on is brought into the view first (landing.ts): the list (or the page's
  // scroll view) moves by as much as it stands under the view's top, at once (no animation, so it
  // is in place by the move).
  const bringCard = useCallback(
    (card: RefObject<ViewRef | null> & { inset?: number }) =>
      bringIntoView({
        card,
        // Round 7 (Android final N2): the card's own top edge stands this far under the bar, as
        // on every other landing (anchors.jumpTo), not the place inside it.
        margin: space.close + (card.inset ?? 0),
        view: () => listRef.current?.getNativeScrollRef() ?? scrollRef.current,
        by: (points) => {
          const to = Math.max(0, at.current + points);
          at.current = to;
          if (listRef.current) listRef.current.scrollToOffset({ offset: to, animated: false });
          else scrollRef.current?.scrollTo({ y: to, animated: false });
        },
        toIndex: () => {
          const index = landRow.current;
          if (index === undefined || index < 0 || !listRef.current) return;
          listRef.current.scrollToIndex({
            index,
            viewPosition: 0,
            viewOffset: space.close,
            animated: false,
          });
        },
      }),
    [],
  );
  useFocusEffect(
    useCallback(() => {
      // Out of sight, it is not in front: it is named once it comes (`away` false). Nor under the
      // page in front (`behind`, 1.5.1 round 2).
      if (asked || away || behind) return undefined;
      const firstLanding = landOn && landed.current !== landOn ? landOn : null;
      landed.current = landOn;
      // Round 7 (iOS final F5): opened by the Now praying bar, on that prayer's player, which is
      // brought into view: never on the title above it, off screen. The page that holds the
      // player, or a page that comes new (its player may still be drawn). The first page that
      // comes takes the ask, whichever it is.
      // 1.5.1: `cameByItself` is how it first came in front, never how it is come back to.
      const itself = byItself.current && !cameBefore.current;
      const player = playerOf(playerLandingAsked(), anchorNodes, !cameBefore.current);
      playerLandingTaken();
      cameBefore.current = true;
      const kept = returnFocus && !player ? returnTo.current : null;
      const target = player ?? firstLanding;
      const landing = !kept && target ? bringCard(target) : null;
      const back = kept ?? landing?.place ?? null;
      returnTo.current = null;
      lastPress.current = null;
      const leaves = comesToFront(screenFocus);
      const namedIn = atOnce.current ? NAMED_AT_ONCE_MS : HEADING_FOCUS_MS;
      naming.open(
        back,
        focusTarget,
        landing ? Math.max(namedIn, LAND_MS) : namedIn,
        coming.current,
        // The page before it went with the screen reader's cursor (naming.ts `cursorGone`).
        atOnce.current,
        unsettled.current,
        // 1.5.1: came by itself (`cameByItself`): over a prayer, named once it pauses or ends.
        itself,
      );
      return () => {
        landing?.stop();
        leaves();
        naming.leave();
        returnTo.current = returnTargetOnLeave(lastPress.current, Date.now());
        // Leaving the page closes the bell's panel; what it showed has been seen.
        if (bellOpenRef.current) {
          bellOpenRef.current = false;
          setBellOpen(false);
          markShownRead();
        }
      };
    }, [
      asked,
      away,
      behind,
      focusTarget,
      naming,
      returnFocus,
      markShownRead,
      screenFocus,
      landOn,
      bringCard,
      anchorNodes,
    ]),
  );
  const lastTopKey = useRef(scrollTopKey);
  useEffect(() => {
    if (lastTopKey.current === scrollTopKey) return;
    lastTopKey.current = scrollTopKey;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [scrollTopKey]);
  // The heading the page waited for has come (`headingComing`): it is named now, if it was not.
  const wasComing = useRef(headingComing);
  useEffect(() => {
    if (wasComing.current === headingComing) return;
    wasComing.current = headingComing;
    if (!headingComing) naming.came(focusTarget);
  }, [headingComing, focusTarget, naming]);
  // What the page shows has settled (`settling`): it is named now, if it was not.
  const wasSettling = useRef(settling);
  useEffect(() => {
    if (wasSettling.current === settling) return;
    wasSettling.current = settling;
    if (!settling) naming.settled();
  }, [settling, naming]);
  const wasPending = useRef(titlePending);
  useEffect(() => {
    if (wasPending.current === titlePending) return;
    wasPending.current = titlePending;
    if (titlePending) naming.startOver();
    else naming.named(focusTarget);
  }, [titlePending, focusTarget, naming]);
  const anchors = useMemo<Anchors>(() => {
    const nodes = anchorNodes;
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
        focusScreenReaderOn(ref, 250);
        return true;
      },
      keepAboveKeyboard: (field) =>
        field.current?.measureInWindow((_x, y, _width, height) => {
          const more = behindKeyboard(y + height, Keyboard.metrics()?.screenY);
          if (!more) return;
          const to = at.current + more;
          scrollRef.current?.scrollTo({ y: to, animated: !reduceMotion });
          listRef.current?.scrollToOffset({ offset: to, animated: !reduceMotion });
        }),
    };
  }, [reduceMotion, anchorNodes]);

  // The bar's ground and compact title follow the scroll (state changes only when they flip).
  const fill = scroll === "fill";
  const [scrolled, setScrolled] = useState(false);
  const [compact, setCompact] = useState(false);
  const titleBottom = useRef(Number.POSITIVE_INFINITY);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    at.current = y;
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
  const large = largeTitle ?? mode === "tab";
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
          accessibilityLanguage={voice(titleLang)}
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
  // 1.5 round 5 (iPad F1, tablet F5): the bell's panel stands in the page's own column, beside
  // the iPad sidebar or the Android rail, never under them, as wide as a column to read.
  const panelColumn = screenWidth > 0 ? columnFrame(screenWidth, insets, layout.column) : null;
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

  // VoiceOver's escape does what the bar's Close (a modal) or Back (a pushed screen) does.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const closeBell = useCallback(() => {
    setBellOpen(false);
    markShownRead();
    // Back to the bell, which says it is collapsed now.
    moveCursor(() => bellRef.current, 200);
  }, [markShownRead]);
  const openEntry = useCallback(
    (entry: InboxEntry) => {
      // An entry with no page of its own only closes the panel, back at the bell.
      if (!inboxHref(entry)) {
        closeBell();
        return;
      }
      setBellOpen(false);
      markShownRead();
      openInboxEntry(router, entry);
    },
    [closeBell, markShownRead, router],
  );
  const bell: BellState | undefined = bellShown
    ? {
        open: bellOpen,
        unread,
        ref: bellRef,
        onToggle: () => (bellOpen ? closeBell() : setBellOpen(true)),
      }
    : undefined;
  const panelOpen = bellShown && bellOpen;

  const appBar =
    mode !== "none" ? (
      <AppBar
        mode={mode}
        title={title}
        home={home}
        searchSection={searchSection}
        bell={bell}
        scrolled={fill || scrolled}
        // A page that fills the screen draws no title of its own: the bar names it at once.
        compactTitle={(mode === "stack" || mode === "modal") && (compact || fill)}
        onClose={onClose}
        onBack={onBack}
        backHint={backHint}
        backShown={showBack}
        headerAction={headerAction}
        slot={session ? <SessionCompleteButton reminderId={session} /> : undefined}
      />
    ) : null;
  const showNowPraying = nowPraying && !chrome.tabAccessory && mode !== "modal";
  const escape =
    mode === "modal"
      ? (onClose ?? goBack)
      : mode === "stack"
        ? showBack
          ? (onBack ?? goBack)
          : undefined
        : mode === "menu" || mode === "menuGroup" || (mode === "explore" && !home)
          ? goBack
          : panelOpen
            ? closeBell
            : undefined;
  // While the bell's panel is open it is all the screen reader reaches (E6).
  const behindPanel = panelOpen
    ? ({
        importantForAccessibility: "no-hide-descendants",
        accessibilityElementsHidden: true,
      } as const)
    : null;

  return (
    <ScreenFocusContext value={screenFocus}>
      <AnchorContext value={anchors}>
        <PageBandContext value={pageBand}>
          <View
            ref={rootRef}
            // Android: what the page shows ends at the keyboard's top, so the page scrolls to all
            // of it (Log in, in a tablet held sideways) and the field being written in stays in
            // sight (1.5 round 5, tablet F4). The window is not made shorter for the keyboard.
            style={away ? AWAY : behind ? BEHIND : { flex: 1, paddingBottom: keyboard.lift }}
            testID={testID}
            onAccessibilityEscape={away || behind ? undefined : escape}
            onLayout={onRootLayout}
            {...(away ? OUT_OF_REACH : null)}
          >
            <Paper />
            {appBar ? (
              <View
                {...behindPanel}
                onLayout={(e) => {
                  const { y, height } = e.nativeEvent.layout;
                  setBarBottom(y + height);
                }}
              >
                {appBar}
                {/* 1.5: while the phone is offline, one line says so under every page's bar. */}
                <OfflineLine words={offline} pending={titlePending} />
              </View>
            ) : null}
            {list ? (
              <FlatList
                {...behindPanel}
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
                // A row asked for before it was laid out (landing.ts `toIndex`): near it first.
                onScrollToIndexFailed={(info) =>
                  listRef.current?.scrollToOffset({
                    offset: info.averageItemLength * info.index,
                    animated: false,
                  })
                }
                // The first page (30 rows) is drawn whole, as before the list was virtualized, so
                // the screen reader finds every row of it; further pages are kept drawn many
                // screens ahead (no clipped subviews: those would hide rows from TalkBack).
                initialNumToRender={30}
                maxToRenderPerBatch={20}
                windowSize={21}
              />
            ) : fill ? (
              <View
                {...behindPanel}
                style={{ flex: 1, paddingLeft: insets.left, paddingRight: insets.right }}
              >
                {head}
                {footer}
              </View>
            ) : scroll ? (
              <ScrollView ref={scrollRef} {...scrollProps} {...behindPanel}>
                <View ref={contentRef} collapsable={false}>
                  {head}
                  {footer}
                </View>
              </ScrollView>
            ) : (
              <View {...behindPanel} style={[{ flex: 1 }, column]}>
                {head}
                {footer}
              </View>
            )}
            {showNowPraying ? (
              <View {...behindPanel}>
                <NowPraying placement="bar" />
              </View>
            ) : null}
            {bellShown ? (
              <NotificationsPanel
                open={bellOpen}
                top={barBottom}
                column={panelColumn}
                edged={panelColumn !== null && panelColumn.width < screenWidth - 0.5}
                onClose={closeBell}
                onOpenEntry={openEntry}
                onShown={noteShownInBell}
              />
            ) : null}
          </View>
        </PageBandContext>
      </AnchorContext>
    </ScreenFocusContext>
  );
}
