import { useFocusEffect, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { AppState, Platform, TextInput, View } from "react-native";

import {
  AFTER_CLOSING_MS,
  announceAfterClosing,
  HEADING_FOCUS_MS,
  NAMED_AT_ONCE_MS,
  type ViewRef,
} from "@/a11y";
import { NAMED_BY_ITSELF_MS } from "@/a11y/naming";
import { prayerSoundingNow, usePrayerSounding } from "@/a11y/prayerQuiet";
import { namesSoFar, useNamedSince } from "@/a11y/voice";
import { useApiResource } from "@/api/hooks";
import type { ItemDetail, ParishBody } from "@/api/types";
import {
  AnswerProblem,
  Button,
  EmptyState,
  Eyebrow,
  Screen,
  Skeleton,
  Text,
  TryAgain,
  useScreenHandle,
} from "@/components";
import { useT } from "@/i18n";
import { offlineNow, useOfflineNow } from "@/offline/network";
import { noAnswerWords } from "@/offline/words";
import {
  offlineLineSaidAt,
  useOfflineSaidByApp,
  useOfflineWordsHere,
  useSaysOfflineItself,
} from "@/offline/OfflineLine";
import { askChangeOrRemove, MANAGE_PATH, removeMyParish, useParishChange } from "@/parish/manage";
import { MyParishCard } from "@/parish/MyParishCard";
import { ParishChooser, WithdrawnNotice } from "@/parish/ParishChooser";
import { ParishWebView, type CantShow } from "@/parish/ParishWebView";
import { takeNowYours, waitsNowYours } from "@/parish/nowYours";
import { onlineNow } from "@/parish/online";
import { useOpenOutside } from "@/parish/openOutside";
import { parishWebState, siteKey, type ParishWebState } from "@/parish/state";
import { PARISH_WEB_IN_APP } from "@/parish/web/config";
import {
  noteFailure,
  noteShown,
  shownLately,
  useParishWeb,
  type WebFailureKind,
} from "@/parish/web/memory";
import type { Scope } from "@/parish/web/policy";
import { failureKind, probeSite, type ProbeAnswer } from "@/parish/web/probe";
import { useQuietRetries, whenCalm } from "@/parish/web/recovery";
import { parseUrl } from "@/parish/web/url";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useBackInFront, useBackOnline } from "@/routes/whenShown";
import { checkMyParish, noteWithdrawn } from "@/screens/myParish";
import { useSettings, type MyParish } from "@/store/settings";
import { space } from "@/theme/tokens";

/**
 * My Parish, the second tab (1.2, owner): the parish's own website and nothing else, under a
 * slim bar with a back arrow at the top left and the parish's name at the top centre. The
 * back arrow asks "Do you want to change or remove this as your parish?" (Cancel, Confirm);
 * Confirm opens the management page (app/(tabs)/(parish)/parish-manage.tsx). Without a
 * website (none listed, one that can't be shown here, one that is a social page, offline),
 * the parish as the website's parish card with Choose another parish and Remove as my
 * parish; without a parish, choosing one (Parishes near me, search) in the website's look.
 *
 * States (DESIGN-1.1 §6.1): A choose (A′ with the "no longer listed" notice), B the website,
 * C no website, D can't show it here (Open website), D′ a social or link page (opens in the
 * browser), E offline; 1.5: W, the site is not answering (Open website, Try again).
 *
 * 1.5 (src/parish/state.ts, web/recovery.ts, web/memory.ts): a site that did not answer is never
 * given up for the run. While the tab is shown (and the app in front) it is tried again quietly,
 * by asking the site whether it answers (web/probe.ts): nothing is said and nothing moves while it
 * fails as before. 1.5 review (owner, PARISH-1): a site that answers is then loaded out of sight
 * (a web view nobody sees or reaches, which says nothing), and only a page that is there takes the
 * card's place; one that still does not show changes nothing, and the gaps go on growing. Round 1:
 * that page takes the card's place as it is: the same web view comes on screen (the site's own
 * screen, drawn away until then), never loaded again, so it cannot fail there and bring the card
 * back, round after round. Within one wait the card is said once and the reader put on the
 * parish's name once: a new reason (the phone back online and the site still silent) is said once
 * more; the phone going offline while the site is not answering keeps W (the app's own line says
 * it, once: PARISH-2), and E coming by itself after that line was said on this tab is not said
 * again, nor E as Try again's answer when the line has said it since the press (1.5 polish); a
 * site that showed here lately keeps W calmly. E with nothing of the parish's page on
 * this phone asks for that page again the same way. Try again loads the site at once (a try out
 * of sight is called off). A site that showed on this phone within 30 days shows before the
 * parish's page has answered. The last failures are kept for Support (support.tsx).
 */

/** How the last try of the site ended, when it failed. */
type Failure = {
  site: string;
  kind: WebFailureKind;
  at: number;
  /**
   * It is what the member's Try again brought: its notice is that question's answer, said. Not
   * when the app's own line has said since the press that the phone is offline (1.5 polish).
   */
  answer?: boolean;
};

/** A quiet try's load of the site out of sight (1.5 review, PARISH-1), and how it ends. */
type Trial = {
  n: number;
  url: string;
  scope: Scope;
  /** Its first page is there. */
  shown: () => void;
  /** It cannot be shown: why. */
  failed: (why: CantShow) => void;
};

/** The parish's details are asked for again (quietly) when the phone's copy is this old. */
const DETAILS_FRESH_MS = 24 * 60 * 60 * 1000;
/**
 * 1.5.1 round 2 (Android device F1): the site's screen left under the card that came in its place
 * by itself over a prayer goes this long after the card has been named (TalkBack is on the card's
 * heading by then), or this long at most after the prayer paused or ended with nothing named.
 */
const UNDER_NAMED_MS = 500;
const UNDER_AT_MOST_MS = 8000;

/**
 * True from the first time this page is on screen. iOS mounts every tab at launch (the
 * system's tab bar), so without it the parish's site loaded behind Explore at every launch, in
 * a web view that was not on screen (its first load ended as "can't show"); now it starts when
 * the person opens the My Parish tab, and stays while they go elsewhere.
 */
function useOpenedOnce(): boolean {
  const focused = useIsFocused();
  const [opened, setOpened] = useState(focused);
  // Kept from an earlier render (React's own pattern for it): once opened, always opened.
  if (focused && !opened) setOpened(true);
  return opened || focused;
}

export default function ParishScreen() {
  const myParish = useSettings((s) => s.myParish);
  // "Choose another parish": the chooser, until another parish is chosen (or Keep my parish).
  const changingFrom = useParishChange((c) => c.from);
  // Another parish chosen (or none kept): the change is over.
  useEffect(() => {
    if (changingFrom && myParish?.id !== changingFrom) useParishChange.getState().end();
  }, [changingFrom, myParish?.id]);
  // Checked while the tab is shown: under a parish page opened from a link, this page is
  // mounted but hidden, and that page answers for the parish itself.
  useFocusEffect(
    useCallback(() => {
      if (myParish) void checkMyParish(myParish);
    }, [myParish]),
  );
  if (!myParish || changingFrom === myParish.id) {
    return (
      <ChooseState
        key="choose"
        keeping={myParish ? () => useParishChange.getState().end() : null}
      />
    );
  }
  return <MineState key={myParish.id} parish={myParish} />;
}

/**
 * State A (and A′): choosing a parish, opened as the website's parish directory is
 * (src/app/parishes: "Find a parish" over the title, the lede, the locator, the search, then
 * the cards).
 */
function ChooseState({ keeping }: { keeping: (() => void) | null }) {
  const t = useT();
  const notice = useSettings((s) => s.parishNotice);
  const myParish = useSettings((s) => s.myParish);
  const { choose } = useLocalSearchParams<{ choose?: string }>();
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const headingRef = useRef<ViewRef>(null);
  return (
    <Screen
      title={t("parish.choose.title")}
      titleHidden
      headingRef={headingRef}
      testID="screen-parish"
    >
      {/* .vf-page-hero: the eyebrow, the title and the lede, centred. */}
      <View
        style={{
          alignItems: "center",
          paddingHorizontal: space.gutter,
          paddingTop: space.close,
          paddingBottom: space.tight,
          gap: space.tight,
        }}
      >
        <Eyebrow align="center">{t("parish.search")}</Eyebrow>
        <View
          ref={headingRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={t("parish.choose.title")}
          testID="parish-choose-title"
        >
          <Text
            variant="pageTitle"
            style={{ textAlign: "center" }}
            textBreakStrategy="balanced"
            lineBreakStrategyIOS="push-out"
          >
            {t("parish.choose.title")}
          </Text>
        </View>
        <Text
          variant="lede"
          tone="soft"
          style={{ textAlign: "center" }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
        >
          {t("parish.choose.lede")}
        </Text>
      </View>
      {notice && !myParish ? (
        <WithdrawnNotice notice={notice} searchRef={searchRef} chooseNow={choose === "1"} />
      ) : null}
      {keeping ? (
        <View style={{ alignItems: "center" }}>
          <Button
            variant="quiet"
            label={t("parish.cancelChange")}
            testID="parish-keep"
            onPress={keeping}
          />
        </View>
      ) : null}
      <ParishChooser searchRef={searchRef} />
    </Screen>
  );
}

/** States B–E: the chosen parish's website, or its card and why the website is not shown. */
function MineState({ parish }: { parish: MyParish }) {
  const t = useT();
  const router = useNav();
  const openOutside = useOpenOutside();
  const opened = useOpenedOnce();
  // The card's heading (the parish's name on its card) and the site's (the one-point strip over
  // the site): two screens, each with its own, since the site's may be drawn out of sight while
  // the card is in front (PARISH-1).
  const cardHeading = useRef<ViewRef>(null);
  const webHeading = useRef<ViewRef>(null);
  const detail = useApiResource<ItemDetail<ParishBody>>(
    `/items/parish/${encodeURIComponent(parish.slug)}`,
    { keep: true },
  );
  // Its page says it is out of the directory: the parish leaves this tab, with its own words (A′),
  // once the tab is shown (as checkMyParish).
  const gone = detail.error?.code === "withdrawn" ? detail.error : null;
  useFocusEffect(
    useCallback(() => {
      if (gone) noteWithdrawn("parish", parish.slug, gone.reason ?? null);
    }, [gone, parish.slug]),
  );
  const trusted = useParishWeb((memory) => shownLately(memory, parish.id, Date.now()));
  const [failure, setFailure] = useState<Failure | null>(null);
  /** The quiet try's load of the site out of sight, while one is on its way. */
  const [trial, setTrial] = useState<Trial | null>(null);
  const trialNow = useRef<number | null>(null);
  /**
   * Which web view of the site this is (its key): a new one for each quiet try and for Try again;
   * the one a quiet try loaded out of sight keeps its number as it comes on screen (PARISH-1).
   */
  const views = useRef(0);
  const [view, setView] = useState(0);
  /** How often the site's page has shown on screen here: a wait after one is a new wait. */
  const [shownTimes, setShownTimes] = useState(0);
  /** The web view (`view`) whose site's first page has shown on screen, if one has (round 6). */
  const [shownView, setShownView] = useState<number | null>(null);
  /**
   * When Try again was pressed (Date.now()), while what it brings has not come yet: that is its
   * answer. 0: nothing is asked.
   */
  const answering = useRef(0);
  /**
   * 1.5.1 (lane parish): when the member last did something here that what comes may answer
   * (Date.now()): the tab came in front, Try again, a later page of the site asked for (Android).
   * The card that comes in the site's place NAMED_BY_ITSELF_MS or more after it came by itself.
   */
  const actedAt = useRef(0);
  /** The tab is in front (kept as it changes, for what comes later to ask). */
  const tabInFront = useRef(false);
  /**
   * 1.5.1 (lane parish): the site that failed last on screen failed by itself, with the tab in
   * front and nothing done here for NAMED_BY_ITSELF_MS (it hung, the phone went offline): the
   * card that comes in its place is drawn only over a prayer, and named once the prayer pauses or
   * ends, if it is still in front (Screen `cameByItself`, as the card first comes in front only:
   * come back to, it is named as any page is).
   */
  const [cardByItself, setCardByItself] = useState(false);
  /**
   * 1.5.1 round 2 (Android device F1): the card came in the site's place by itself over a prayer.
   * The site's screen, with its heading, stays under the card (Screen `behind`), in reach as it
   * was, until the card has been named once the prayer pauses or ends: TalkBack, whose cursor
   * stood on that heading, would otherwise put it somewhere by itself as the heading went, and say
   * it over the prayer ("Via Fidei, Home. Button"). `from`: the names made so far (voice.ts).
   */
  const [held, setHeld] = useState<{
    from: number;
    site: Extract<ParishWebState, { kind: "web" }>;
  } | null>(null);
  const heldNow = useRef(false);
  /** Quiet tries waiting for the site's screen under the card to go (it keeps its web view). */
  const heldWaits = useRef(new Set<() => void>());
  const afterHeld = (signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      if (!heldNow.current || signal.aborted) {
        resolve();
        return;
      }
      const go = () => {
        heldWaits.current.delete(go);
        signal.removeEventListener("abort", go);
        resolve();
      };
      heldWaits.current.add(go);
      signal.addEventListener("abort", go);
    });
  const body = detail.data?.body ?? null;
  const state = parishWebState({
    body,
    loading: detail.status === "loading",
    failure,
    trusted,
    inApp: PARISH_WEB_IN_APP,
    // Asked for, and no answer at all: E, with no site to try yet (its error is there only
    // while nothing of the page is).
    pageOffline: detail.error?.code === "offline",
  });
  /** E before anything of the parish's page is here: the page itself is what is asked again. */
  const alone = state.kind === "offline" && state.url === null;

  // The parish's details, asked for again quietly when this phone has only its copy, or one
  // from more than a day ago (the app may have been kept for days): what is shown stays.
  const fetched = useRef(0);
  useEffect(() => {
    if (detail.data && !detail.copy) fetched.current = Date.now();
  }, [detail.data, detail.copy]);
  const details = useRef({ detail, kind: state.kind, alone });
  useEffect(() => {
    details.current = { detail, kind: state.kind, alone };
  });
  const refreshDetails = useCallback(() => {
    const { detail: now, kind, alone: offline } = details.current;
    // Nothing of it to show: its notice asks again by itself (AnswerProblem, or E's quiet tries).
    if ((kind === "unknown" || offline) && now.error) return;
    const stale = fetched.current > 0 && Date.now() - fetched.current > DETAILS_FRESH_MS;
    if (now.copy || (now.error && now.error.code !== "withdrawn") || stale) void now.reload();
  }, []);
  useFocusEffect(refreshDetails);
  useBackInFront(refreshDetails);
  useBackOnline(refreshDetails, Boolean(detail.copy || detail.error));

  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  /** W has stood on the card in this wait (until the site is on screen again). */
  const waited = useRef(false);
  useEffect(() => {
    if (state.kind === "waiting") waited.current = true;
    else if (state.kind === "web") waited.current = false;
  }, [state.kind]);

  /**
   * A try of the site failed: what that means now (the phone is asked whether it is online only
   * when the site gave no answer at all), and a line in the log Support may be sent. `still`:
   * the try it was is still the one that counts (a try out of sight that was called off meanwhile
   * changes nothing on the screen). `quiet`: a quiet try's, never what Try again brought.
   */
  const failedNow = async (
    url: string,
    scope: Scope,
    fail: Pick<CantShow, "kind" | "why" | "answered" | "notConnected" | "later">,
    still: () => boolean = () => true,
    quiet = false,
  ): Promise<WebFailureKind> => {
    const asks = fail.kind === "unreachable" && !fail.answered && !fail.notConnected;
    const kind = failureKind(fail, asks ? await onlineNow() : true);
    if (!live.current) return kind;
    noteFailure(parish.id, { host: parseUrl(url)?.hostname ?? "?", kind, why: fail.why });
    if (!still()) return kind;
    // 1.5 review (PARISH-2): the site not answering, and now the phone offline: W stays, and the
    // app's own line says once that the phone is offline (nothing moves, nothing is said twice).
    const shown = kind === "offline" && waited.current ? "unreachable" : kind;
    const asked = quiet ? 0 : answering.current;
    if (!quiet) answering.current = 0;
    // What Try again brought is its answer, and is said (E: OfflineNotice), unless the app's own
    // line has said since the press that the phone is offline (1.5 polish): that was the answer,
    // heard once. E then stands to be read, and the card coming puts the reader on the parish's
    // name, once. Round 5 repair: a later page of a site that showed (Android) is the member's own
    // move too, asked for then: the line said before it was not its answer, so E says why.
    const pressed = fail.later ?? asked;
    if (fail.later) actedAt.current = Math.max(actedAt.current, fail.later);
    const answer = pressed > 0 && offlineLineSaidAt() < pressed;
    if (!quiet) {
      const inFront = tabInFront.current && AppState.currentState !== "background";
      const byItself = inFront && Date.now() - actedAt.current >= NAMED_BY_ITSELF_MS;
      setCardByItself(byItself);
      // Round 2 (F1): over a prayer, the site's screen stays under the card until it is named.
      setHeld(
        byItself && prayerSoundingNow() && state.kind === "web"
          ? { from: namesSoFar(), site: state }
          : null,
      );
    }
    setFailure({ site: siteKey(scope), kind: shown, at: Date.now(), answer });
    return kind;
  };

  /**
   * The site's page is on screen (its load `n`, `view`): trusted from now, and the wait is over
   * (the next starts anew).
   */
  const shownOnScreen = (url: string, n: number) => {
    noteShown(parish.id, url);
    setShownTimes((k) => k + 1);
    setShownView(n);
    answering.current = 0;
  };

  /**
   * 1.5 review (PARISH-1): the site loaded out of sight, on its own screen drawn where nobody sees
   * or reaches it (the screen reader never goes there, and it says nothing). Once its first page
   * is there, and the site may come over the card (nothing being said, no prayer being prayed
   * aloud: whenCalm), that same screen and web view come in the card's place with the page they
   * have, in the same change as the try's end: nothing is loaded again, so nothing can fail again
   * on screen. True then; false when it fails (noted as every failure is, and what it means stands
   * on the card), or when the try is called off (Try again loads the site afresh meanwhile: what
   * the try had is not brought over it).
   */
  const outOfSight = (url: string, scope: Scope, signal: AbortSignal) =>
    new Promise<boolean>((resolve) => {
      if (signal.aborted) {
        resolve(false);
        return;
      }
      const n = ++views.current;
      let over = false;
      const end = (shown: boolean) => {
        if (over) return;
        over = true;
        signal.removeEventListener("abort", calledOff);
        const current = trialNow.current === n;
        if (current) trialNow.current = null;
        if (shown && current) {
          shownOnScreen(url, n);
          const site = siteKey(scope);
          setFailure((was) => (was?.site === site ? null : was));
        }
        setTrial((was) => (was?.n === n ? null : was));
        resolve(shown && current);
      };
      const calledOff = () => end(false);
      signal.addEventListener("abort", calledOff);
      trialNow.current = n;
      setView(n);
      setTrial({
        n,
        url,
        scope,
        shown: () => void whenCalm(signal).then(() => end(true)),
        failed: (why) =>
          void failedNow(url, scope, why, () => trialNow.current === n, true).finally(() =>
            end(false),
          ),
      });
    });

  /**
   * Asks the site whether it answers; it shows again when it does. A quiet try (`quiet`, with its
   * signal) loads it out of sight first: only a page that is there takes the card's place, and it
   * is that very page. Asked by the member (E's Try again), it is loaded on screen at once.
   */
  const ask = async (url: string, scope: Scope, quiet?: { signal: AbortSignal }) => {
    refreshDetails();
    const signal = quiet?.signal;
    const answer: ProbeAnswer | null = await probeSite(url, [scope], signal);
    if (!answer || signal?.aborted || !live.current) return undefined;
    // Asked by the member, and the site came meanwhile (a try out of sight brought it): that is
    // the answer, whatever this question's own; it is never loaded twice, nor covered by the card.
    if (!signal && details.current.kind === "web") return null;
    if (answer.ok) {
      if (signal) return (await outOfSight(url, scope, signal)) ? null : undefined;
      // E's Try again: the site on screen at once (a try out of sight is called off), and what it
      // brings is the answer.
      const site = siteKey(scope);
      trialNow.current = null;
      answering.current = Date.now();
      actedAt.current = answering.current;
      setHeld(null);
      setView(++views.current);
      setFailure((was) => (was?.site === site ? null : was));
      return null;
    }
    const why = `probe: ${answer.why}`;
    return failedNow(url, scope, { ...answer, why, notConnected: false }, undefined, !!signal);
  };

  /** E's Try again with no site yet: the parish's page is asked for again. */
  const askPage = async (): Promise<"offline" | null | undefined> => {
    const failed = await detail.reload();
    if (!live.current || failed === undefined) return undefined;
    if (failed === null) return null;
    return failed.code === "offline" ? "offline" : undefined;
  };

  const waiting = state.kind === "waiting" || state.kind === "offline";
  /** The quiet try as things stand now (a try that waited tries what stands when it goes on). */
  const quietTry = useRef<(signal: AbortSignal) => Promise<unknown>>(async () => undefined);
  useEffect(() => {
    quietTry.current = async (signal) => {
      if (state.kind !== "waiting" && state.kind !== "offline") return;
      if (state.url === null) await detail.reload();
      else await ask(state.url, state.scope, { signal });
    };
  });
  useQuietRetries({
    waiting,
    since: failure?.at ?? 0,
    // One wait for one site (or for the parish's page), until its page has shown on screen.
    wait: `${!waiting ? "" : state.url === null ? "page" : siteKey(state.scope)}#${shownTimes}`,
    tryNow: async (signal) => {
      // 1.5.1 round 2: while the site's screen is under the card, a try waits for it to go (the
      // try's own web view would take its place), then tries as things stand by then.
      await afterHeld(signal);
      if (!signal.aborted) await quietTry.current(signal);
    },
  });

  // What stands under the card changes there (E came to an end, the site answered with another
  // reason, the parish's page came): the notice the screen reader may have been on has gone, so it
  // is put on the parish's name, and what stands there now speaks for itself. The web view's
  // screen names itself.
  const card = useScreenHandle();
  const focused = useIsFocused();
  // E says for itself that the phone is offline, and what to do: the app's own "You're offline"
  // (src/offline/OfflineLine.tsx) is not said again over it, nor once the phone is back. With no
  // site yet, only once its words have said so (round 4: OfflineNotice).
  useSaysOfflineItself(focused && state.kind === "offline" && state.url !== null);
  // 1.5 review (PARISH-2): the other way round, the app's own line has said it already, on this
  // tab, this time the phone is offline (the site's first page was still coming): E, coming by
  // itself after it, stands to be read and is not said again. As the answer to Try again it is,
  // and as what a later page of a site that showed brought (round 5 repair, `later`).
  const saidByApp = useOfflineSaidByApp();
  const [saidHere, setSaidHere] = useState(false);
  const [saidSeen, setSaidSeen] = useState(saidByApp);
  // Kept from an earlier render (React's own pattern for it): said while this tab was in front.
  if (saidSeen !== saidByApp) {
    setSaidSeen(saidByApp);
    setSaidHere(saidByApp && focused);
  }
  const offlineSaid = saidHere && !failure?.answer;
  const before = useRef(state);
  useEffect(() => {
    const was = before.current;
    before.current = state;
    const onCard = (s: ParishWebState) => s.kind !== "web" && s.kind !== "loading";
    const same =
      was.kind === state.kind && (was.kind !== "offline" || (was.url === null) === alone);
    if (same || !onCard(was) || !onCard(state)) return;
    // 1.5 round 5 (pixel-r2 F-transient): on Android before TalkBack puts itself elsewhere (the
    // notice, or the Try again it stood on, went), as when the card comes (`swapped` below).
    const ms = Platform.OS === "android" ? NAMED_AT_ONCE_MS : 250;
    // Round 8, lane quiet: the card changed by itself (the site failed, the phone went offline):
    // while a prayer is said aloud it is drawn only (its notice says itself once the prayer
    // pauses or ends, holdForPrayer).
    if (focused && AppState.currentState !== "background" && !prayerSoundingNow()) {
      card.focusHeading(ms);
    }
  });

  // 1.5 round 4 (Pixel F8): Set as my parish brought the tab in front, and TalkBack lost the box
  // it stood on with the page it was on. It puts itself on the first thing it finds about 300 ms
  // later (the web view, which said "Webview", or the header's Back), so on Android the parish's
  // name is focused before that (Screen `namedAtOnce`). iOS is named as any page is. Round 2: from
  // the press (this page is made for the parish as it is set, and "… is now your parish" waits)
  // until the parish's page has been named, whichever of its screens that is. The screen that
  // stands while the parish's details come is not named on its stand-in (`headingComing` below);
  // the card that may come in its place is named at once too.
  const [setNow] = useState(() =>
    Platform.OS === "android" && waitsNowYours(parish.id) ? namesSoFar() : null,
  );
  // Round 3 (verify r4-polish r2): details that took longer than HEADING_WAIT_MAX_MS, the stand-in
  // named meanwhile. The parish's own page is still to be named at once as it comes (its names
  // are counted from then): the site's heading (Screen `headingComing`), or the card that takes
  // the stand-in's place, which was named the usual way, HEADING_FOCUS_MS later.
  const standing = state.kind === "loading";
  const [ownFrom, setOwnFrom] = useState(setNow);
  const [stood, setStood] = useState(standing);
  // Kept from an earlier render (React's own pattern for it): the stand-in gave way while in front.
  if (stood !== standing) {
    setStood(standing);
    if (!standing && setNow !== null && focused) setOwnFrom(namesSoFar());
  }
  const namedSince = useNamedSince(ownFrom);
  // 1.5 round 5 (pixel-r2 F-transient): the card and the site's screen take each other's place
  // with the tab in front (the site failed: W, E; Try again or a quiet try brought it back). The
  // screen the reader stood on goes with TalkBack's cursor, and TalkBack put its own on the first
  // thing it found about 250 ms later ("Via Fidei, Home. Button", or the header's Back) before
  // the page was named the usual way. On Android the screen that comes is named at once too, from
  // the swap until it has been named (by then or elsewhere: the tab left meanwhile, the page that
  // comes is named, and this one is named as any page is when it is come back to).
  const onScreen = state.kind === "web" || state.kind === "loading";
  const [wasOnScreen, setWasOnScreen] = useState(onScreen);
  const [swapFrom, setSwapFrom] = useState<number | null>(null);
  // Kept from an earlier render (React's own pattern for it): the screens swapped while in front.
  if (wasOnScreen !== onScreen) {
    setWasOnScreen(onScreen);
    const inFront = focused && AppState.currentState !== "background";
    setSwapFrom(Platform.OS === "android" && inFront ? namesSoFar() : null);
    if (onScreen) setHeld(null);
  }
  // Round 2 (F1): the site's screen under the card goes once the card has been named.
  const heldNamed = useNamedSince(held?.from ?? null);
  const sounding = usePrayerSounding((s) => s.sounding);
  useEffect(() => {
    heldNow.current = held !== null;
    if (!held) {
      for (const go of [...heldWaits.current]) go();
      return undefined;
    }
    const ms = heldNamed ? UNDER_NAMED_MS : sounding ? null : UNDER_AT_MOST_MS;
    if (ms === null) return undefined;
    const id = setTimeout(() => setHeld(null), ms);
    return () => clearTimeout(id);
  }, [held, heldNamed, sounding]);
  useEffect(() => {
    tabInFront.current = focused;
    if (focused) actedAt.current = Date.now();
  }, [focused]);
  const swapNamed = useNamedSince(swapFrom);
  const swapped = swapFrom !== null && !swapNamed;
  const namedAtOnce = (setNow !== null && !namedSince) || swapped;

  // "{name} is now your parish", said after the parish's name (the heading) is focused. On
  // Android the name came sooner (namedAtOnce), and so does this, as long after the name as on
  // iOS: before what the site says of itself ("… loaded"), which waits only for the name. Round 3:
  // never while the stand-in stands alone (only the parish's own page, named, is followed by it).
  useFocusEffect(
    useCallback(() => {
      if (standing) return undefined;
      const name = takeNowYours(parish.id);
      if (!name) return undefined;
      const sooner = Platform.OS === "android" ? HEADING_FOCUS_MS - NAMED_AT_ONCE_MS : 0;
      return announceAfterClosing(t("parish.nowYours", { name }), AFTER_CLOSING_MS - sooner);
    }, [parish.id, t, standing]),
  );
  // The tab left before it was said (its details still coming): never said later, as when it was
  // left before its time came.
  const onTab = useRef(focused);
  useEffect(() => {
    if (onTab.current && !focused) takeNowYours(parish.id);
    onTab.current = focused;
  }, [focused, parish.id]);

  const openPage = () =>
    router.push(
      pathForItem({ type: "parish", slug: parish.slug, title: parish.title }) ?? "/parish",
    );
  const manage = () => askChangeOrRemove(t, () => router.push(MANAGE_PATH));
  /**
   * Try again: the site itself, at once, from its start (and the parish's details); a quiet try
   * still loading it out of sight is called off.
   */
  const retry = () => {
    trialNow.current = null;
    answering.current = Date.now();
    actedAt.current = answering.current;
    setHeld(null);
    setView(++views.current);
    setFailure(null);
    return detail.reload();
  };

  // B (and while the parish's page loads, which is most often B): literally just the website
  // under the slim bar. 1.5 review (PARISH-1): while a quiet try loads the site, this same screen
  // is drawn out of sight over the card (Screen `away`: nobody sees it, touches it or reads it);
  // once its page is there it comes in the card's place as it is, with its web view and its page.
  const away = onScreen ? null : trial;
  // 1.5.1 round 2 (F1): under the card that came by itself over a prayer, until it is named.
  const behind = !onScreen && held !== null;
  const site = state.kind === "web" ? state : (away ?? (behind && held ? held.site : null));
  const siteScreen =
    onScreen || away || behind ? (
      <Screen
        key="web"
        away={!onScreen && !behind}
        behind={behind}
        header="stack"
        backShown
        onBack={manage}
        // Back asks first (P2): the screen reader says so before it is pressed.
        backHint={t("myParish.backHint")}
        title={parish.title}
        titleHidden
        scroll="fill"
        headingRef={webHeading}
        namedAtOnce={namedAtOnce}
        // While the parish's details come, its heading is a stand-in (below), which the site's own
        // takes the place of: the page is named on that one, once (1.5 round 4, round 2).
        headingComing={state.kind === "loading"}
        // 1.5 round 6 (verify r5-parish): until this web view's first page is on screen, the
        // site may fail at once, twice, and the card comes in its place (named, at once on
        // Android). Named before then, its name was begun and cut off by the card's: so it is
        // named once its page is there, or after HEADING_WAIT_MAX_MS at most; a site that fails
        // before then leaves the name to the card, said once.
        settling={onScreen && shownView !== view}
        testID={onScreen ? "screen-parish" : behind ? "parish-web-behind" : "parish-web-trial"}
      >
        {site && opened ? (
          <ParishWebView
            // One web view for one site (the parish's details coming again never reload it), and
            // for one load of it: the one a quiet try loaded out of sight comes on screen as it is.
            key={`${siteKey(site.scope)}#${view}`}
            trial={away !== null}
            parishName={parish.title}
            startUrl={site.url}
            scope={site.scope}
            headingRef={webHeading}
            onManage={manage}
            // 1.5.1 round 4: a page that ends over a prayer long after the member's last act waits.
            actedAt={actedAt}
            // On screen: the wait is over, and the next one starts from the first gap.
            onShown={away ? away.shown : () => shownOnScreen(site.url, view)}
            onCantShow={away ? away.failed : (why) => void failedNow(site.url, site.scope, why)}
          />
        ) : (
          <>
            <View
              ref={webHeading}
              accessible
              accessibilityRole="header"
              accessibilityLabel={parish.title}
              testID="parish-web-heading"
              style={{ height: 1, alignSelf: "stretch" }}
            />
            {state.kind === "loading" ? (
              <Skeleton what={t("tabs.myParish")} rows={4} />
            ) : (
              // Its place, until the tab is first opened (the page around it is laid out).
              <View style={{ flex: 1 }} testID="parish-web-waiting" />
            )}
          </>
        )}
      </Screen>
    ) : null;
  return (
    <>
      {/* 1.5.1 round 2: the site's screen first, so that the card is drawn over it (`behind`). */}
      {siteScreen}
      {onScreen ? null : (
        <Screen
          key="card"
          handle={card}
          title={parish.title}
          titleHidden
          headingRef={cardHeading}
          namedAtOnce={namedAtOnce}
          cameByItself={cardByItself}
          testID="screen-parish"
        >
          <MyParishCard
            parish={parish}
            body={body}
            headingRef={cardHeading}
            onOpenPage={openPage}
            onChoose={() => useParishChange.getState().begin(parish.id)}
            onRemove={() => removeMyParish(t, parish)}
          />
          {state.kind === "unknown" && detail.error && detail.error.code !== "withdrawn" ? (
            <View style={{ padding: space.gutter, paddingTop: space.wide }}>
              <AnswerProblem answer={detail} serverWords={t("error.generic")} />
            </View>
          ) : null}
          <StateContent
            state={state}
            openOutside={openOutside}
            retry={retry}
            offlineSaid={offlineSaid}
            askOffline={async () => {
              actedAt.current = Date.now();
              if (state.kind !== "offline") return undefined;
              if (state.url === null) return askPage();
              const now = await ask(state.url, state.scope);
              return now === "offline" ? "offline" : now === null ? null : undefined;
            }}
          />
        </Screen>
      )}
    </>
  );
}

/**
 * E's notice: offline, with Try again. Said as it comes, unless `said` is true then (1.5 review,
 * PARISH-2: the app's own line has said it on this tab already): it stands to be read, and stays
 * unsaid while it stands, whatever the line does meanwhile. Try again's answer is said.
 *
 * Round 4, `page`: there is no site yet, and it is the parish's page in Via Fidei that got no
 * answer. Online, Via Fidei is not answering, and nothing says that the phone is offline; it says
 * for itself that the phone is offline (useSaysOfflineItself) only once its words have said so,
 * until the phone is back; going offline after "Via Fidei isn't answering", the app's line says it
 * in the card's offline words (round 2). A site that could not be reached is the phone's
 * (failureKind).
 */
function OfflineNotice({
  askOffline,
  said,
  page,
}: {
  askOffline: () => Promise<"offline" | null | undefined>;
  said: boolean;
  page: boolean;
}) {
  const t = useT();
  const [told] = useState(said);
  const focused = useIsFocused();
  const offline = useOfflineNow();
  const words = (off: boolean) => (page ? noAnswerWords(t, off) : t("account.offline"));
  const toldOffline = useRef(false);
  useEffect(() => {
    if (!offline) toldOffline.current = false;
  }, [offline]);
  const saysOffline = useCallback(() => toldOffline.current, []);
  useSaysOfflineItself(focused && page, saysOffline);
  // Round 4, round 2: offline after its words said that Via Fidei was not answering, the app's
  // line says so in the card's words, once ("Connect to the internet and try again"), never
  // "Showing saved copies" over a card that shows no site. Round 3: the line drawn says them too.
  useOfflineWordsHere(page ? "account.offline" : null);
  return (
    <View style={{ padding: space.gutter, paddingTop: space.wide }}>
      <TryAgain
        problem="offline"
        tone={!page || offline ? "offline" : "error"}
        text={words(offline)}
        // Said as before round 4 (its words offline are what they were), in the words of now.
        sayKey={words(true)}
        textNow={() => words(offlineNow())}
        onSay={(now) => (toldOffline.current = now === words(true))}
        label={t("parish.web.tryAgain")}
        testID="parish-offline"
        buttonTestID="parish-retry"
        again={askOffline}
        told={told}
        // Round 8: it comes by itself (the site lost with the network); never over a prayer.
        holdForPrayer
        // What takes its place is named: the site's own screen its heading, on the card the
        // parish's name (MineState).
        onWorked={() => undefined}
      />
    </View>
  );
}

/** What shows under the card in place of the website (states C, D, D′, E, W). */
function StateContent({
  state,
  openOutside,
  retry,
  askOffline,
  offlineSaid,
}: {
  state: ParishWebState;
  openOutside: (url: string) => void;
  retry: () => Promise<unknown>;
  /**
   * Offline's Try again: the site is asked whether it answers, or with no site yet the parish's
   * page (the card stays meanwhile).
   */
  askOffline: () => Promise<"offline" | null | undefined>;
  /** The app's own line has said here that the phone is offline (E, coming now, is not said). */
  offlineSaid: boolean;
}) {
  const t = useT();
  switch (state.kind) {
    case "offline":
      return <OfflineNotice askOffline={askOffline} said={offlineSaid} page={state.url === null} />;
    case "waiting":
      // Said once as it comes; the quiet tries say nothing, and change nothing until the site
      // answers. Try again loads it at once.
      return (
        <EmptyState
          live
          // Round 8: it comes by itself (the site did not answer); never over a prayer.
          holdForPrayer
          text={t("parish.web.notAnswering")}
          testID="parish-waiting"
          action={
            <View style={{ gap: space.tight }}>
              <Button
                label={t("parish.web.open")}
                hint={t("common.opensBrowser")}
                testID="parish-open-website"
                onPress={() => openOutside(state.url)}
              />
              <Button
                variant="secondary"
                label={t("parish.web.tryAgain")}
                testID="parish-retry"
                onPress={() => void retry()}
              />
            </View>
          }
        />
      );
    case "none":
      return <EmptyState text={t("parish.web.none")} testID="parish-no-website" />;
    case "cantShow":
      return (
        <EmptyState
          text={t("parish.web.cantShow")}
          testID="parish-cant-show"
          action={
            <View style={{ gap: space.tight }}>
              <Button
                label={t("parish.web.open")}
                hint={t("common.opensBrowser")}
                testID="parish-open-website"
                onPress={() => openOutside(state.url)}
              />
              <Button
                variant="secondary"
                label={t("parish.web.tryAgain")}
                testID="parish-retry"
                onPress={() => void retry()}
              />
            </View>
          }
        />
      );
    case "elsewhere":
      return (
        <EmptyState
          text={t("parish.web.elsewhere", { host: state.host })}
          testID="parish-elsewhere"
          action={
            <Button
              label={t("parish.web.open")}
              hint={t("common.opensBrowser")}
              testID="parish-open-website"
              onPress={() => openOutside(state.url)}
            />
          }
        />
      );
    // A server from before websites (§6.6): the card alone, no sentence.
    case "unknown":
    case "loading":
    case "web":
      return null;
  }
}
