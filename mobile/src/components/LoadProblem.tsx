import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing, useInFront } from "@/a11y";
import { afterPrayer } from "@/a11y/prayerQuiet";
import { hasComeByItself } from "@/api/again";
import { type ApiError, problemIn, type Problem } from "@/api/errors";
import type { ResourceState } from "@/api/hooks";
import { useT, type Translate } from "@/i18n";
import { offlineNow, useConnection, useOfflineNow } from "@/offline/network";
import {
  useOfflineSaidByApp,
  useOfflineSaidHere,
  useOfflineWordsHere,
  useSaysOfflineItself,
} from "@/offline/OfflineLine";
import { askedOnce, useBackInFront, useBackOnline, useWhenShown } from "@/routes/whenShown";
import { space } from "@/theme/tokens";
import { Button } from "./Button";
import { EmptyState } from "./Layout";
import { Notice } from "./Notice";
import { useOnePress } from "./onePress";
import { useScreenFocus } from "./Screen";
import { Text } from "./Text";

/** How asking for a page ended (the outcomes of src/goals/actions.ts, src/journal/actions.ts). */
type Asked = { ok: true } | { ok: false; failure: string };

/**
 * Pure and tested: what a page says about how its asking ended. Null when the copy came, and
 * when the answer was that there is none: the page says that in its own words.
 */
export function problemOf(result: Asked): Problem | null {
  if (result.ok) return null;
  switch (result.failure) {
    case "signed_out":
    case "unavailable":
    case "missing":
      return null;
    case "offline":
      return "offline";
    case "rate_limited":
      return "busy";
    default:
      return "server";
  }
}

/**
 * Asks for what a page shows each time the page is shown (useWhenShown), and once more when the
 * internet is back: `problem` while the latest answer could not be had. For a page about one
 * thing, `here` is whether it is on the phone, and `gone` whether it is known to be no longer
 * there: the server said so, or it was here until now.
 */
export function useLoading(
  ask: () => Promise<Asked>,
  here = false,
): {
  problem: Problem | null;
  gone: boolean;
  load: () => Promise<Problem | null>;
  shown: RefObject<boolean>;
} {
  const [{ loaded, problem }, setState] = useState<{ loaded: boolean; problem: Problem | null }>({
    loaded: false,
    problem: null,
  });
  const load = useMemo(
    () =>
      askedOnce(async () => {
        const now = problemOf(await ask());
        setState({ loaded: true, problem: now });
        return now;
      }),
    [ask],
  );
  const shown = useWhenShown(load);
  useBackOnline(load, problem === "offline");
  const [had, setHad] = useState(false);
  if (here && !had) setHad(true);
  return { problem, gone: !here && (had || (loaded && !problem)), load, shown };
}

/**
 * Why something is not here, with Try again. It is said when it appears (unless `told`). It stays
 * while it is tried again, so the screen reader keeps its place on the button, and is said again
 * when that ends the same way. When it works the notice goes, and its button with it: the screen
 * reader is moved to the page's heading, or where `onWorked` puts it.
 */
export function TryAgain<P extends string>({
  problem,
  text,
  tone = "error",
  label,
  again,
  onWorked,
  testID,
  buttonTestID,
  told = false,
  sayKey,
  textNow,
  onSay,
  quiet,
  hidden,
  holdForPrayer,
}: {
  problem: P;
  text: string;
  tone?: "error" | "offline" | "info";
  /** What the button says, when it is not Try again. */
  label?: string;
  /**
   * What it says has just been said otherwise (the app's own offline line): it appears to be
   * read, and is not said again as it does. Try again's answer is said all the same.
   */
  told?: boolean;
  /**
   * Resolves with what stands in the way now: null once it has worked, undefined when the page
   * shows something else by then.
   */
  again: () => Promise<P | null | undefined>;
  onWorked?: () => void;
  testID?: string;
  buttonTestID?: string;
  /**
   * Round 4, where the words also change with the network alone ("You're offline" or "Via Fidei
   * isn't answering"): what makes them new (Notice's `sayKey`: that change is drawn, not said), and
   * the words as they are when a press ends the same way. `onSay` is told whenever they are said.
   */
  sayKey?: string;
  textNow?: () => string;
  onSay?: (text: string) => void;
  /** Round 5: drawn, and not said as it comes (Notice `quiet`); `hidden`: not drawn either. */
  quiet?: boolean;
  hidden?: boolean;
  /** Round 8: it comes by itself; not said while a prayer is said aloud (Notice). */
  holdForPrayer?: boolean;
}) {
  const t = useT();
  const screen = useScreenFocus();
  const inFront = useInFront();
  const newPress = useOnePress();
  const [busy, setBusy] = useState(false);
  const press = async () => {
    if (!newPress()) return;
    setBusy(true);
    const now = await again();
    setBusy(false);
    // The page was left meanwhile: what came is not to move the one that is in front now.
    if (!inFront()) return;
    // Another reason takes this one's place, and speaks for itself.
    if (now === problem) {
      const words = textNow?.() ?? text;
      onSay?.(words);
      announce(words);
    } else if (now === null) (onWorked ?? (() => screen?.focusHeading(250)))();
  };
  return (
    <Notice
      live={!told}
      testID={testID}
      tone={tone}
      text={text}
      sayKey={sayKey}
      onSay={onSay}
      quiet={quiet}
      hidden={hidden}
      holdForPrayer={holdForPrayer}
      action={
        <Button
          testID={buttonTestID}
          variant="secondary"
          label={label ?? t("error.retry")}
          busy={busy}
          onPress={() => void press()}
        />
      }
    />
  );
}

/**
 * Pure and tested: what a page says about a problem. `saved`: it shows the phone's copy. `server`:
 * in place of "This page could not be loaded…", where it is only a part of the page that is missing.
 * `offline`: the phone is offline now (src/offline/network.ts offlineNow). Round 4: no answer came
 * while it is online, and Via Fidei is not answering: never "You're offline" then.
 */
export function problemWords(
  t: Translate,
  problem: Problem,
  { saved = false, server, offline }: { saved?: boolean; server?: string; offline: boolean },
): string {
  switch (problem) {
    case "offline":
      if (!offline) return t(saved ? "noAnswer.showingSaved" : "noAnswer.nothingSaved");
      return t(saved ? "offline.showingSaved" : "offline.nothingSaved");
    case "busy":
      return t("site:auth.error.rateLimited");
    case "soon":
      return t(saved ? "site:auth.error.rateLimited" : "error.busyNow");
    case "server":
      return saved ? t("error.notUpdated") : (server ?? t("error.notLoaded"));
  }
}

/** How long a failure is fresh: the page that is shown next need not ask again at once. */
const FRESH_MS = 3000;

/**
 * What could not be had is asked for again without a press: as soon as the internet is back, as
 * the app comes to the front, and when the page is shown again. After a refusal that is soon over
 * the answer itself does it, in its time (useApiResource).
 */
function useAsksAgain(ask: () => unknown, problem: Problem | null): void {
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  });
  const since = useRef(0);
  useEffect(() => {
    since.current = Date.now();
  }, [problem]);
  const again = useCallback(() => {
    if (problem && problem !== "soon") latest.current();
  }, [problem]);
  useFocusEffect(
    useCallback(() => {
      if (Date.now() - since.current > FRESH_MS) again();
    }, [again]),
  );
  useBackInFront(again);
  useBackOnline(again, problem === "offline");
}

/**
 * On a page that could not be brought from the server: why, whether what is shown is the phone's
 * copy, and Try again.
 *
 * It also asks by itself (useAsksAgain), and the notice goes when that has worked, with the button
 * the screen reader may have been on. Nobody pressed anything then: a page that was empty until
 * now is answered as Try again is; where the phone's copy was shown, the reader may be anywhere in
 * it and stays there, and is told that it is up to date. `onCame` is for a page of which only a
 * part was missing. That it still does not come is not said again. `failure` is why it is not here,
 * for what comes in its own time after a refusal.
 */
export function LoadProblem({
  problem,
  saved = false,
  load,
  onLoaded,
  onCame,
  serverWords,
  failure = null,
  part = false,
}: {
  problem: Problem;
  /** There is a copy on the phone, and it is what the page shows. */
  saved?: boolean;
  /**
   * Round 5 (verify r4-offline r3, Explore Home): what is missing is only a part of a page that
   * shows what this phone keeps besides (the day on Explore, beside its saved featured prayers).
   * Offline, the page's line says "Showing saved copies", and it is the one that says the phone is
   * offline there: this notice is drawn, with Try again, and not said as it comes; it gives the
   * page no words of its own (useOfflineWordsHere) and is no telling of its own
   * (useSaysOfflineItself).
   */
  part?: boolean;
  load: () => Promise<Problem | null | undefined>;
  onLoaded?: () => void;
  onCame?: () => void;
  serverWords?: string;
  failure?: ApiError | null;
}) {
  const t = useT();
  const screen = useScreenFocus();
  const inFront = useInFront();
  const offline = useOfflineNow();
  // 1.5 review: "You're offline, and this hasn't been saved…" is this page's own telling that the
  // phone is offline: the app's line is not said after it (OfflineVoice), whenever it has not been
  // said yet. Opened offline, and also where the line waited over a prayer and this page came next:
  // "Showing saved copies" would be wrong here (polish lane data). Round 4: only once its words
  // have said so (online, no answer came: "Via Fidei isn't answering"), until the phone is back.
  const appSaidIt = useOfflineSaidByApp();
  // Round 8 (Android A1, iOS nit-1): the app's line said this very sentence on this page while it
  // still showed only "Loading" (OfflineLine `overdue`): drawn here, taken as said, not said again.
  const lineSaidHere = useOfflineSaidHere(inFront);
  // Round 5 (iPad F3, iPhone round-2 F4): offline, a page that shows what was saved on this
  // device is told so by the app's one line under its bar ("You're offline. Showing saved
  // copies."). This notice would say it a second time, drawn under it and said after it: it is not
  // drawn while that line is, and is taken as said (its words online, Via Fidei not answering,
  // are not said either when the network comes back: the page asks again then, by itself). Try
  // again could not help offline; it is back with the notice.
  const lineShown = useConnection((s) => s.offline);
  const hidden = problem === "offline" && saved && lineShown;
  const toldOffline = useRef(false);
  useEffect(() => {
    if (!offline) toldOffline.current = false;
  }, [offline]);
  const saysOffline = useCallback(() => inFront() && toldOffline.current, [inFront]);
  useSaysOfflineItself(problem === "offline" && !appSaidIt && !part, saysOffline);
  // Round 4, round 2: going offline after its words said that Via Fidei was not answering, the
  // app's line says so in this page's offline words, where nothing is saved: never "Showing saved
  // copies" (polish lane data), and once, by the line. Round 3: the line drawn under the page's
  // bar says them too, and a prayer's page that shows this shows no prayer to wait for.
  useOfflineWordsHere(problem === "offline" && !saved && !part ? "offline.nothingSaved" : null);
  /** Its words, with the phone offline (`off`) or online. */
  const words = (off: boolean) =>
    problemWords(t, problem, { saved, server: serverWords, offline: off });
  const cameNow =
    onCame ??
    (saved
      ? () => announceAfterClosing(t("a11y.upToDate"))
      : (onLoaded ?? (() => screen?.focusHeading(250))));
  // Round 8, lane quiet (Android A3: "This page is up to date now." over a prayer): nobody pressed
  // anything, so while a prayer is said aloud nothing is said nor moved; once it pauses or ends,
  // done once if this page is still in front (prayerQuiet.ts). Round 8 repair: "This page is up to
  // date now." waits for the end of the prayer; the phone gone offline again meanwhile, it is no
  // longer true then and is dropped (the line says it is offline). Only a page that is up to date
  // says so: one that had nothing to show still has the reader put on its heading.
  const upToDate = onCame !== undefined || saved;
  const came = () => void afterPrayer(cameNow, () => inFront() && !(upToDate && offlineNow()));
  /** What is asked now; a press while it already asks by itself is answered by that answer. */
  const asking = useRef<{ pressed: boolean; answer: ReturnType<typeof load> } | null>(null);
  const ask = (pressed: boolean) => {
    if (asking.current) {
      asking.current.pressed ||= pressed;
      return asking.current.answer;
    }
    const now = { pressed, answer: load() };
    asking.current = now;
    void now.answer.then((problem) => {
      asking.current = null;
      if (problem === null && !now.pressed && inFront()) came();
    });
    return now.answer;
  };
  useAsksAgain(() => ask(false), problem);
  const answered = useRef(came);
  useEffect(() => {
    answered.current = came;
  });
  useEffect(
    () => () => {
      if (failure && hasComeByItself(failure) && inFront()) answered.current();
    },
    [failure, inFront],
  );
  return (
    <TryAgain
      testID="load-problem"
      buttonTestID="load-retry"
      problem={problem}
      tone={problem === "offline" && offline ? "offline" : "error"}
      text={words(offline)}
      // Said as before round 4 (the words offline are what they were), in the words of the moment.
      sayKey={words(true)}
      textNow={() => words(offlineNow())}
      onSay={(said) => (toldOffline.current = problem === "offline" && said === words(true))}
      quiet={(part || (!saved && lineSaidHere)) && problem === "offline" && offline}
      hidden={hidden}
      // Round 8, lane quiet (iOS should-fix-1, Android A2): it comes by itself, when the page's
      // answer fails (Via Fidei silent: after about 46 s); never said over a prayer.
      holdForPrayer
      again={() => ask(true)}
      onWorked={onLoaded}
    />
  );
}

/** What a page has of one answer of the website (useApiResource, usePagedList). */
type Answer = Pick<ResourceState<unknown>, "error" | "copy" | "reload">;

/**
 * LoadProblem for what is drawn from one answer of the website: nothing while there is one. An
 * address the website does not have says so, without a button that could not help.
 */
export function AnswerProblem({
  answer,
  problem = answer.error && problemIn(answer.error),
  onLoaded,
  onCame,
  serverWords,
  part,
}: {
  answer: Answer;
  /** Where the page knows more than the answer tells (it is not what was asked for). */
  problem?: Problem | null;
  onLoaded?: () => void;
  onCame?: () => void;
  serverWords?: string;
  /** LoadProblem's `part`. */
  part?: boolean;
}) {
  const t = useT();
  const { error, reload } = answer;
  if (!error && !problem) return null;
  if (!problem) {
    const text = t(error?.code === "withdrawn" ? "error.withdrawn" : "notFound.body");
    return <Notice live holdForPrayer tone="error" text={text} testID="not-found" />;
  }
  return (
    <LoadProblem
      problem={problem}
      load={async () => {
        const now = await reload();
        return now && problemIn(now);
      }}
      onLoaded={onLoaded}
      onCame={onCame}
      serverWords={serverWords}
      failure={error}
      part={part}
    />
  );
}

/**
 * Whether SavedCopy says anything for `copy`: not while the app-wide line says that the phone is
 * offline (1.5, src/offline/OfflineLine.tsx), which would only be said twice. For what holds it.
 */
export function useCopyShown(copy: Problem | null): boolean {
  const lineShown = useConnection((s) => s.offline);
  return copy !== null && !(copy === "offline" && lineShown);
}

/** That what the page shows is this phone's copy, and why; nothing when it is the website's answer. */
export function SavedCopy({ answer, testID }: { answer: Answer; testID?: string }) {
  const t = useT();
  const offline = useOfflineNow();
  const { copy, reload } = answer;
  useAsksAgain(reload, copy);
  const shown = useCopyShown(copy);
  if (!copy || !shown) return null;
  const tone = copy === "offline" && offline ? "offline" : "info";
  return (
    <Notice tone={tone} text={problemWords(t, copy, { saved: true, offline })} testID={testID} />
  );
}

/**
 * In place of a goal or a journal that is not on the phone: it is on its way, could not be had
 * (LoadProblem), or is no longer there (`gone` says so, once the page is in front). The page's
 * title is a stand-in until that is known (Screen's `titlePending`), which puts the screen
 * reader on the heading then; what it stood on in one that has just gone, has gone too.
 */
export function NotHere({
  gone,
  problem,
  load,
  testID,
}: {
  /** The words for one that is no longer there; null while that is not known. */
  gone: string | null;
  problem: Problem | null;
  load: () => Promise<Problem | null>;
  testID: string;
}) {
  const t = useT();
  const screen = useScreenFocus();
  const [wasHere] = useState(gone !== null);
  useFocusEffect(
    useCallback(() => {
      return gone && wasHere ? screen?.focusHeading(250) : undefined;
    }, [gone, wasHere, screen]),
  );
  if (gone) return <EmptyState live holdForPrayer testID={testID} text={gone} />;
  return (
    <View style={{ paddingHorizontal: space.gutter }}>
      {problem ? (
        <LoadProblem problem={problem} load={load} onLoaded={() => undefined} />
      ) : (
        <Text variant="meta" tone="faint">
          {t("site:common.loading")}
        </Text>
      )}
    </View>
  );
}
