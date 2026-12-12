import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { View } from "react-native";

import { announce, useInFront } from "@/a11y";
import { askedByItself, hasComeByItself } from "@/api/again";
import { problemIn, type Problem } from "@/api/errors";
import type { ResourceState } from "@/api/hooks";
import { useT, type Translate } from "@/i18n";
import { useBackOnline, useWhenShown } from "@/routes/whenShown";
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
  const load = useCallback(async () => {
    const now = problemOf(await ask());
    setState({ loaded: true, problem: now });
    return now;
  }, [ask]);
  const shown = useWhenShown(load);
  useBackOnline(load, problem === "offline");
  const [had, setHad] = useState(false);
  if (here && !had) setHad(true);
  return { problem, gone: !here && (had || (loaded && !problem)), load, shown };
}

/**
 * Why something is not here, with Try again. It is said when it appears. It stays while it is tried
 * again, so the screen reader keeps its place on the button, and is said again when that ends the
 * same way. When it works the notice goes, and its button with it: the screen reader is moved to
 * the page's heading, or where `onWorked` puts it.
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
}: {
  problem: P;
  text: string;
  tone?: "error" | "offline" | "info";
  /** What the button says, when it is not Try again. */
  label?: string;
  /**
   * Resolves with what stands in the way now: null once it has worked, undefined when the page
   * shows something else by then.
   */
  again: () => Promise<P | null | undefined>;
  onWorked?: () => void;
  testID?: string;
  buttonTestID?: string;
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
    if (now === problem) announce(text);
    else if (now === null) (onWorked ?? (() => screen?.focusHeading(250)))();
  };
  return (
    <Notice
      live
      testID={testID}
      tone={tone}
      text={text}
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
 */
export function problemWords(
  t: Translate,
  problem: Problem,
  { saved = false, server }: { saved?: boolean; server?: string } = {},
): string {
  switch (problem) {
    case "offline":
      return t(saved ? "offline.showingSaved" : "offline.nothingSaved");
    case "busy":
      return t("site:auth.error.rateLimited");
    case "soon":
      return t(saved ? "site:auth.error.rateLimited" : "error.busyNow");
    case "server":
      return saved ? t("error.notUpdated") : (server ?? t("error.notLoaded"));
  }
}

/**
 * On a page that could not be brought from the server: why, whether what is shown is the phone's
 * copy, and Try again.
 */
export function LoadProblem({
  problem,
  saved = false,
  load,
  onLoaded,
  serverWords,
}: {
  problem: Problem;
  /** There is a copy on the phone, and it is what the page shows. */
  saved?: boolean;
  load: () => Promise<Problem | null | undefined>;
  onLoaded?: () => void;
  serverWords?: string;
}) {
  const t = useT();
  return (
    <TryAgain
      testID="load-problem"
      buttonTestID="load-retry"
      problem={problem}
      tone={problem === "offline" ? "offline" : "error"}
      text={problemWords(t, problem, { saved, server: serverWords })}
      again={load}
      onWorked={onLoaded}
    />
  );
}

/** What a page has of one answer of the website (useApiResource, usePagedList). */
type Answer = Pick<ResourceState<unknown>, "error" | "copy" | "reload">;

/** How long a failure is fresh: the page that is shown next need not ask again at once. */
const FRESH_MS = 3000;

/**
 * What the website's answer is missing for is asked for again without a press: as soon as the
 * internet is back, and when the page is shown again (useLoading does the same). After a refusal
 * that is soon over the answer itself does it, in its time (useApiResource).
 */
function useAsksAgain({ error, reload }: Answer, problem: Problem | null): void {
  const since = useRef(0);
  useEffect(() => {
    since.current = Date.now();
  }, [problem]);
  useWhenShown(
    useCallback(() => {
      if (!problem || problem === "soon") return;
      if (Date.now() - since.current > FRESH_MS) void reload();
    }, [problem, reload]),
  );
  useBackOnline(
    useCallback(() => {
      if (error) askedByItself(error);
      void reload();
    }, [error, reload]),
    problem === "offline",
  );
}

/**
 * LoadProblem for what is drawn from one answer of the website: nothing while there is one. An
 * address the website does not have says so, without a button that could not help.
 *
 * When what was missing comes without a press the notice goes too: the screen reader that stood on
 * it is put on the page's heading then. `part`: it is missing in a part of a page only, or the
 * page says itself what has come (a search), and the screen reader is left where it is.
 */
export function AnswerProblem({
  answer,
  problem = answer.error && problemIn(answer.error),
  onLoaded,
  part = onLoaded !== undefined,
  serverWords,
}: {
  answer: Answer;
  /** Where the page knows more than the answer tells (it is not what was asked for). */
  problem?: Problem | null;
  onLoaded?: () => void;
  part?: boolean;
  serverWords?: string;
}) {
  const t = useT();
  const screen = useScreenFocus();
  const inFront = useInFront();
  const { error, reload } = answer;
  useAsksAgain(answer, problem);
  useEffect(
    () => () => {
      if (error && !part && hasComeByItself(error) && inFront()) screen?.focusHeading(250);
    },
    [error, part, inFront, screen],
  );
  if (!error && !problem) return null;
  if (!problem) {
    const text = t(error?.code === "withdrawn" ? "error.withdrawn" : "notFound.body");
    return <Notice live tone="error" text={text} testID="not-found" />;
  }
  return (
    <LoadProblem
      problem={problem}
      load={async () => {
        const now = await reload();
        return now && problemIn(now);
      }}
      onLoaded={onLoaded}
      serverWords={serverWords}
    />
  );
}

/** That what the page shows is this phone's copy, and why; nothing when it is the website's answer. */
export function SavedCopy({ answer, testID }: { answer: Answer; testID?: string }) {
  const t = useT();
  const { copy } = answer;
  useAsksAgain(answer, copy);
  if (!copy) return null;
  const tone = copy === "offline" ? "offline" : "info";
  return <Notice tone={tone} text={problemWords(t, copy, { saved: true })} testID={testID} />;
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
  if (gone) return <EmptyState live testID={testID} text={gone} />;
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
