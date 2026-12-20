/**
 * Offline (1.5, design A+): one line, under the bar of every page, while the phone is offline:
 * "You're offline. Showing saved copies." It stands still (no motion), says itself to the screen
 * reader as one plain text when it is reached (right after the bar), grows with the text up to
 * 200 %, and is never a button. Going offline is said once, for the whole app (OfflineVoice), not
 * by every page that shows the line; coming back too. Opened offline, it is said once the first
 * page has been named (1.5 review: the page's own "saved copy" notice gives way to the line, and
 * the line comes before the heading, where the screen reader is not put). It is said only where
 * saved copies are shown: on the pages of the tabs, not on the landing nor on the sign-in pages
 * (polish lane data). A page that shows no saved copy draws what holds there instead: "You're
 * offline. Connect to the internet and try again." (OfflineWords: the page says which). Round 4,
 * round 3: where a part of the page says that nothing of it is saved, the line drawn says that
 * part's words, as the line said there does (useOfflineWordsHere): never "Showing saved copies".
 * Round 7 (iOS final F7): that part's notice draws those very words, so the line is not drawn
 * there at all: the sentence is drawn once, and read once.
 */
import { useSegments } from "expo-router";
import { use, useEffect, useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import Svg, { Line, Path } from "react-native-svg";
import { create } from "zustand";

import { announce, ScreenFocusContext, useInFront } from "@/a11y";
import { namesSoFar, say, useNamedSince } from "@/a11y/voice";
import { usePlayer } from "@/audio";
import { isActiveState } from "@/audio/nowPraying";
import { Text } from "@/components/Text";
import { useT, type MessageKey } from "@/i18n";
import { useAskedOver, useOnboarding } from "@/onboarding/plan";
import { welcomePending, whenWelcomeHeard } from "@/onboarding/welcome";
import { useTheme } from "@/theme";
import { useSafeInsets } from "@/theme/layout";
import { border, space } from "@/theme/tokens";
import { useConnection } from "./network";

/** A cloud with a stroke through it, in the website's line style; decorative (the words say it). */
function NoCloud({ size, color }: { size: number; color: string }) {
  const p = {
    stroke: color,
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  return (
    <Svg
      testID="offline-line-cloud"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      aria-hidden
    >
      <Path d="M7.5 18.5H17a4 4 0 0 0 1.2-7.8 6 6 0 0 0-10.9-2.4A4.6 4.6 0 0 0 7.5 18.5z" {...p} />
      <Line x1="4" y1="3.5" x2="20" y2="20.5" {...p} />
    </Svg>
  );
}

/**
 * What the line says, as the page has it (Screen's `offline`). "saved", the app's own line, where
 * the page shows saved copies: every page of the tabs (as OfflineVoice says it there), and the
 * Terms & Conditions and Privacy Policy with this device's copy. "connect" where it shows none,
 * and needs the internet: Log in, Create account, Forgot password and Verify email, outside the
 * tabs, the Terms & Conditions or Privacy Policy when this device keeps no copy, and the page for
 * an address the app does not have (round 5). Polish lane data, round 4: chosen by the sign-in
 * state (round 3), the line said "Connect to the internet and try again" over the Terms' saved
 * copy, signed out.
 */
export type OfflineWords = "saved" | "connect";

/** The words of the line, as each page that draws one has them, with whether it is in front. */
const pagesWords = new Map<object, { inFront: () => boolean; words: OfflineWords }>();

/**
 * The words of the line on the page in front now: what OfflineVoice says (round 4: a line held
 * over a prayer is said in the words of the page shown when it is finally said, as that page draws
 * them). The app's own words where no page in front draws a line.
 */
function wordsInFront(): OfflineWords {
  for (const { inFront, words } of pagesWords.values()) if (inFront()) return words;
  return "saved";
}

/** The line's words, as the page has them. */
export const offlineLineKey = (words: OfflineWords) =>
  words === "connect" ? "account.offline" : "offline.line";

/**
 * The words a part of a page draws for the phone being offline, where the line's would contradict
 * it (round 4, round 2): "You're offline, and this hasn't been saved on this device yet." where
 * nothing is saved (LoadProblem), "You're offline. Connect to the internet and try again." on My
 * Parish's card with no site yet. Each with its page (`page`: that page's useInFront, one function
 * for the whole page) and whether that page is the one in front now (`shown`). Round 3: kept in a
 * store, so that the line drawn on that page, and OfflineVoice, follow it as it comes and goes.
 */
type PartWords = { page: () => boolean; key: MessageKey; shown: boolean };
const useParts = create<{ parts: ReadonlyMap<object, PartWords> }>(() => ({ parts: new Map() }));

function setPart(mine: object, part: PartWords | null): void {
  useParts.setState(({ parts }) => {
    const next = new Map(parts);
    if (part) next.set(mine, part);
    else next.delete(mine);
    return { parts: next };
  });
}

/** The words a part of the page `page` draws for the phone being offline; null where none does. */
function partKeyOn(parts: ReadonlyMap<object, PartWords>, page: () => boolean): MessageKey | null {
  for (const part of parts.values()) if (part.page === page) return part.key;
  return null;
}

/**
 * While `key` is given, the part that calls it draws the phone's being offline in those words, on
 * its page. The line under that page's bar says them too (round 4, round 3: the line drawn and the
 * line said are one sentence), and where the app's line is said with that page in front (the part
 * said until then that Via Fidei was not answering, and the phone has gone offline since), it is
 * said in them: never "Showing saved copies" over a page that shows nothing saved (polish lane
 * data, held-line-over-unsaved-page). Bookkeeping: nothing is drawn or said here.
 */
export function useOfflineWordsHere(key: MessageKey | null): void {
  const page = useInFront();
  const whileShown = use(ScreenFocusContext)?.whileShown;
  const [mine] = useState(() => ({}));
  // As plain text for the effect: TypeScript cannot follow every key of the app through it.
  const words: string | null = key;
  useEffect(() => {
    if (!words) return undefined;
    const now = (shown: boolean) => setPart(mine, { page, key: words as MessageKey, shown });
    now(false);
    // Shown while its page is the one in front (Screen's naming), as that page comes and goes. On
    // no page that is named, never: it gives its words to no other page.
    const stop = whileShown?.(() => {
      now(true);
      return () => now(false);
    });
    return () => {
      stop?.();
      setPart(mine, null);
    };
  }, [mine, words, page, whileShown]);
}

/**
 * The words the app's line is said in, as the page in front has them when it is said: a part's
 * own (useOfflineWordsHere: shown, for its page is in front), else the line that page draws.
 * Round 8 (Android A1, iOS nit-1): on a page that still shows only "Loading" after
 * PAGE_COMING_MS (`overdue`), "You're offline, and this hasn't been saved on this device yet.":
 * a copy kept on this phone would be shown by then, and the page says the same when its question
 * ends; never "Showing saved copies" there. `page`: that page (useInFront), for which the line has
 * said its words then (useOfflineSaidHere).
 */
function lineInFront(): { key: MessageKey; page: (() => boolean) | null } {
  for (const { key, shown } of useParts.getState().parts.values())
    if (shown) return { key, page: null };
  for (const page of useComing.getState().overdue.values())
    if (page()) return { key: "offline.nothingSaved", page };
  return { key: offlineLineKey(wordsInFront()), page: null };
}

/**
 * Round 7 (iOS final F4): how long at most the app's line waits for the page in front to show what
 * it has, while that page still shows only "Loading" (Screen's `titlePending`). Most pages know by
 * then whether they have a copy (about 2 s offline); one still asking by then is not waited for any
 * longer, so the line is never held back for long.
 */
export const PAGE_COMING_MS = 8000;

/**
 * Round 7 (iOS final F4): the pages in front that still show only "Loading", and how often one of
 * them has stopped (`settled`), so OfflineVoice looks again even when the two came in one draw.
 * A page whose answer is still to come may yet say for itself that the phone is offline ("You're
 * offline, and this hasn't been saved on this device yet."): the line said over its "Loading" would
 * be followed by that page's own sentence, two offline sentences in a row.
 */
const useComing = create<{
  pages: ReadonlySet<object>;
  settled: number;
  /**
   * Round 8: the pages in front still showing only "Loading" after PAGE_COMING_MS (no longer
   * waited for), each with its page (useInFront), until they show what they have or are left.
   */
  overdue: ReadonlyMap<object, () => boolean>;
}>(() => ({
  pages: new Set(),
  settled: 0,
  overdue: new Map(),
}));
const comingTimers = new Map<object, ReturnType<typeof setTimeout>>();

function setComing(mine: object, coming: boolean, page: () => boolean = () => false): void {
  const timer = comingTimers.get(mine);
  if (timer) clearTimeout(timer);
  comingTimers.delete(mine);
  // Waited for PAGE_COMING_MS at most: then it counts as come, and as overdue (round 8).
  if (coming)
    comingTimers.set(
      mine,
      setTimeout(() => overdueNow(mine, page), PAGE_COMING_MS),
    );
  useComing.setState(({ pages, settled, overdue }) => {
    // Shown again, or gone: no longer overdue.
    const notOverdue = new Map(overdue);
    const wasOverdue = notOverdue.delete(mine);
    if (pages.has(mine) === coming) return wasOverdue ? { overdue: notOverdue } : {};
    const next = new Set(pages);
    if (coming) next.add(mine);
    else next.delete(mine);
    return { pages: next, settled: coming ? settled : settled + 1, overdue: notOverdue };
  });
}

/** PAGE_COMING_MS have passed and the page still shows only "Loading". */
function overdueNow(mine: object, page: () => boolean): void {
  comingTimers.delete(mine);
  useComing.setState(({ pages, settled, overdue }) => {
    if (!pages.has(mine)) return {};
    const next = new Set(pages);
    next.delete(mine);
    return { pages: next, settled: settled + 1, overdue: new Map(overdue).set(mine, page) };
  });
}

/** Whether the page in front still shows only "Loading" (PAGE_COMING_MS at most). */
const pageComingNow = (): boolean => useComing.getState().pages.size > 0;

/**
 * The line itself, while the phone is offline; nothing otherwise. Its words are the page's
 * (`words`), as the app's line is said there. Where a part of the page draws its own offline words
 * (useOfflineWordsHere), the line is said in them and not drawn (round 7: that part draws them).
 */
export function OfflineLine({
  words = "saved",
  pending = false,
}: {
  words?: OfflineWords;
  /** Round 7: the page still shows only "Loading" (Screen's `titlePending`). */
  pending?: boolean;
}) {
  const t = useT();
  const offline = useConnection((s) => s.offline);
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  // Round 5 (iPad F4, Android tablet F6): what covers the window's sides (the iPad sidebar in
  // landscape is the left inset) is kept clear, as the bar and the page's column keep it: the words
  // stand centred over the page, not over the whole window. The line's colour still runs under it.
  const insets = useSafeInsets();
  const inFront = useInFront();
  const [mine] = useState(() => ({}));
  // Known also while the phone is online: the line may be said as the page comes, offline.
  useEffect(() => {
    pagesWords.set(mine, { inFront, words });
    return () => void pagesWords.delete(mine);
  }, [mine, inFront, words]);
  // Round 7 (iOS final F4): while the page shows only "Loading", in front, OfflineVoice waits.
  const whileShown = use(ScreenFocusContext)?.whileShown;
  const [coming] = useState(() => ({}));
  useEffect(() => {
    if (!pending || !whileShown) return undefined;
    const stop = whileShown(() => {
      setComing(coming, true, inFront);
      return () => setComing(coming, false);
    });
    return () => {
      stop();
      setComing(coming, false);
    };
  }, [coming, pending, whileShown, inFront]);
  const partKey = useParts((s) => partKeyOn(s.parts, inFront));
  // Round 8: still only "Loading" after PAGE_COMING_MS, it draws what the line says there.
  const overdue = useComing((s) => s.overdue.has(coming));
  if (!offline) return null;
  // Round 7 (iOS final F7; round 5, nit 3: one offline sentence a page): where a part of the page
  // gives the words, its own notice draws that very sentence, with Try again, and the screen
  // reader reads it there. The line would only draw it a second time just above it: it is not
  // drawn at all then (until round 7 it was drawn, hidden from the screen reader).
  if (partKey) return null;
  const text = t(overdue ? "offline.nothingSaved" : offlineLineKey(words));
  return (
    <View
      testID="offline-line"
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.tight,
        paddingVertical: space.tight,
        paddingLeft: insets.left + space.gutter,
        paddingRight: insets.right + space.gutter,
        backgroundColor: colors.paperWarm,
        borderBottomWidth: border.hairline,
        borderBottomColor: colors.rule,
      }}
    >
      <NoCloud size={Math.round(18 * Math.min(fontScale, 2))} color={colors.inkSoft} />
      <Text variant="meta" weight="medium" tone="soft" style={{ flexShrink: 1 }}>
        {text}
      </Text>
    </View>
  );
}

/** The pages a prayer is prayed on (an item's page in these sections, an Hour). */
const PRAYED_ON: ReadonlySet<string> = new Set([
  "prayers",
  "novenas",
  "devotions",
  "guides",
  "hours",
]);

/** Pure and tested: whether the route `segments` are a page that a prayer is prayed on. */
export function prayedOn(segments: readonly string[]): boolean {
  const at = segments.length - 2;
  return at >= 0 && PRAYED_ON.has(segments[at]!) && /^\[.+\]$/.test(segments[at + 1]!);
}

/**
 * The pages that say for themselves that the phone is offline, each with whether it is in front
 * now (1.5: My Parish's card when its website could not be reached for want of a connection,
 * "You're offline. Connect to the internet and try again."; and, when the app was opened offline,
 * a page that has nothing saved, "You're offline, and this hasn't been saved on this device yet.").
 */
const sayers = new Set<() => boolean>();
const always = () => true;

/**
 * While `saying`, the page says for itself that the phone is offline, whenever it is in front
 * (`inFront`; always, for one that says it only while it is). Going offline then counts as told:
 * OfflineVoice does not say it again after that page's words (two "You're offline" in a row would
 * only be said twice), nor elsewhere afterwards, nor that it is back. Pure bookkeeping: nothing is
 * drawn or said here.
 */
export function useSaysOfflineItself(saying: boolean, inFront: () => boolean = always): void {
  useEffect(() => {
    if (!saying) return undefined;
    const mine = () => inFront();
    sayers.add(mine);
    return () => void sayers.delete(mine);
  }, [saying, inFront]);
}

/** Whether a page in front says for itself, now, that the phone is offline. */
const pageSaysOffline = (): boolean => [...sayers].some((inFront) => inFront());

/**
 * The app's own line has said that the phone is offline (`at`: when, by Date.now()), and not yet
 * that it is back.
 */
const appSaidIt = create<{ said: boolean; at: number; page: (() => boolean) | null }>(() => ({
  said: false,
  at: 0,
  page: null,
}));

/**
 * Round 8 (Android A1, iOS nit-1): whether the app's line said "You're offline, and this hasn't
 * been saved on this device yet." on the page `page` (useInFront) while it still showed only
 * "Loading", and has not said yet that the phone is back: that page's own notice is that very
 * sentence, drawn and not said again.
 */
export function useOfflineSaidHere(page: () => boolean): boolean {
  return appSaidIt((s) => s.said && s.page === page);
}

/**
 * True while the app's own line (OfflineVoice) has said that the phone is offline and not yet that
 * it is back: a page whose own offline words would only say it again keeps them to be read
 * (1.5 review, PARISH-2: My Parish's card).
 */
export function useOfflineSaidByApp(): boolean {
  return appSaidIt((s) => s.said);
}

/**
 * When the app's own line said that the phone is offline (Date.now()), while it has not said yet
 * that it is back; 0 otherwise. 1.5 polish: said since My Parish's Try again was pressed, the line
 * was that question's answer, heard; the card's own offline words are not said again over it.
 */
export function offlineLineSaidAt(): number {
  return appSaidIt.getState().at;
}

/**
 * Says, once for the whole app, that the phone is offline, and then that it is back: politely,
 * behind what is being said and never over the name of a page (src/a11y/voice.ts), and never over a
 * prayer: on a prayer's page, or while Pray along prays, it waits, and what is over by then is not
 * said at all (round 4, round 3: a prayer's page that shows no prayer, for nothing of it is saved,
 * holds nothing back). It is said only on a page of the tabs, where saved copies are shown, once
 * one has been named since the member came in (useNamedSince), after the name of the page that is
 * in front by then: opened offline (1.5 review), and also signed out, where it waits until the
 * member is inside (polish lane data: the landing and the sign-in pages have no saved copies; on a
 * sheet over the tabs it waits until the sheet is closed, and under a question of the first entry
 * until it is answered). Just signed in, it waits until the welcome has been heard
 * (whenWelcomeHeard). Where the page in front has said for itself that the phone is offline
 * (useSaysOfflineItself), that is the telling: nothing more is said of it. What is in front is
 * looked at as the words would be said, and the words are those of the line that page draws (round
 * 4: "You're offline. Connect to the internet and try again." where it shows no saved copy, as the
 * Terms & Conditions with none kept, when a prayer that held the line ends there), or a part's own
 * where the line's would contradict it (round 2, useOfflineWordsHere: "You're offline, and this
 * hasn't been saved on this device yet." where nothing is saved; round 3: the line drawn there says
 * them too). Mounted once, in the root layout; it draws nothing.
 */
export function OfflineVoice() {
  const t = useT();
  const offline = useConnection((s) => s.offline);
  const segments = useSegments() as readonly string[];
  const front = segments[0];
  // How often the screen reader had been put on something as the tabs came in front; null while
  // the member is outside (on the landing, signed out).
  const [cameIn, setCameIn] = useState<number | null>(null);
  if (front === "(tabs)" && cameIn === null) setCameIn(namesSoFar());
  if (front === "landing" && cameIn !== null) setCameIn(null);
  const namedInside = useNamedSince(cameIn);
  // A question of the first entry over the tabs (location, notifications) shows no saved copy.
  const askedOver = useAskedOver(segments);
  /**
   * A page of the tabs is in front, with nothing asked over it, and one has been named since the
   * member came in.
   */
  const inside = front === "(tabs)" && namedInside && !askedOver;
  const praying = usePlayer((s) => isActiveState(s.state));
  // Round 4, round 3: a prayer's page shows no prayer while a part of it says that nothing is
  // saved (useOfflineWordsHere, shown with its page): there is nothing to wait for there, and the
  // line is said on it, in that part's words.
  const showsNothingSaved = useParts((s) => [...s.parts.values()].some((part) => part.shown));
  const overAPrayer = praying || (prayedOn(segments) && !showsNothingSaved);
  // Round 7 (iOS final F4): the page in front still shows only "Loading". It may yet say for itself
  // that the phone is offline: the line waits until it shows what it has (PAGE_COMING_MS at most),
  // and then follows the rules below (not said after that page's own offline sentence). `settled`
  // counts the pages that stopped: looked at again, even when that came in the same draw.
  const pageComing = useComing((s) => s.pages.size > 0);
  const pageSettled = useComing((s) => s.settled);
  /** Over a prayer now, inside now: looked at again as the words would be said. */
  const prayerNow = useRef(overAPrayer);
  const insideNow = useRef(inside);
  useEffect(() => {
    prayerNow.current = overAPrayer;
    insideNow.current = inside;
  }, [overAPrayer, inside]);
  /** "You're offline" has been said, and not yet that it is back. */
  const told = useRef(false);
  /** A page in front said it for itself, this time the phone is offline. */
  const toldByPage = useRef(false);
  /** "You're offline" is on its way: its cancel. */
  const coming = useRef<(() => void) | null>(null);
  /** The words in the language of the moment they are said (the welcome may come first). */
  const tNow = useRef(t);
  useEffect(() => {
    tNow.current = t;
  }, [t]);
  // Nothing has been said yet in this run.
  useEffect(() => appSaidIt.setState({ said: false, at: 0, page: null }), []);
  useEffect(() => {
    // Round 8, lane quiet (iOS should-fix-2, Android A4): a page's own telling holds only for the
    // time the phone is offline. Back online over a prayer (this returns below until the prayer is
    // left) it is over all the same: kept, it silenced the next time offline on every page, and
    // the "You're back online." after it.
    if (!offline) toldByPage.current = false;
    // Over a prayer, nothing is said: going offline, nor coming back (round 7, iOS final F1: both
    // are said once the prayer is left, as this runs again then, if they still hold; a line that
    // was said is followed by "You're back online." only then).
    if (overAPrayer) return;
    if (offline) {
      if (pageComing) return;
      // Not before a page of the tabs has been named (and then after its name).
      if (!inside || told.current || toldByPage.current || coming.current) return;
      // Round 4: in the words of the page in front as it is said (its line's words: "Connect to
      // the internet and try again" where it shows no saved copy; round 2: a part's own, where
      // nothing is saved), not of the page it was held on.
      /** The page the line's words were those of, as they were said (round 8). */
      let saidOn: (() => boolean) | null = null;
      const line = () =>
        say(
          () => {
            const { key, page } = lineInFront();
            saidOn = page;
            return tNow.current(key);
          },
          () => {
            coming.current = null;
            told.current = true;
            // Set as the line is said, not as it is asked for: a page that says it for itself
            // before then is the telling (below), and its words are then said.
            appSaidIt.setState({ said: true, at: Date.now(), page: saidOn });
          },
          false,
          () => {
            // A prayer came in front meanwhile, or the tabs were left, or a question of the first
            // entry came over them (it may come with the end of the welcome): said once that is
            // over.
            if (prayerNow.current || !insideNow.current || useOnboarding.getState().step !== null) {
              coming.current = null;
              return false;
            }
            // Round 7 (iOS final F4): a page came in front meanwhile that still shows only
            // "Loading": looked at again once it shows what it has (`pageSettled`).
            if (pageComingNow()) {
              coming.current = null;
              return false;
            }
            if (pageSaysOffline()) {
              coming.current = null;
              toldByPage.current = true;
              return false;
            }
            return true;
          },
        );
      if (!welcomePending()) {
        coming.current = line();
        return;
      }
      // Just signed in: "Welcome, Emma. You're logged in." is on its way, by a timer of its own.
      // The line waits until it has been heard: said on its heels, TalkBack would cut one off
      // for the other, and the line is said only once (polish lane data).
      let given = false;
      let cancel: (() => void) | null = null;
      coming.current = () => {
        given = true;
        cancel?.();
      };
      void whenWelcomeHeard().then(() => {
        if (!given) cancel = line();
      });
      return;
    }
    coming.current?.();
    coming.current = null;
    if (!told.current) return;
    told.current = false;
    appSaidIt.setState({ said: false, at: 0, page: null });
    announce(t("offline.backOnline"));
    // Only a change is said: the language changing meanwhile says nothing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline, inside, overAPrayer, pageComing, pageSettled]);
  useEffect(() => () => coming.current?.(), []);
  return null;
}
