import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing, useAnnounced } from "@/a11y";
import { useT } from "@/i18n";
import { askedOnce, useBackInFront, useBackOnline, useWhenShown } from "@/routes/whenShown";
import { space } from "@/theme/tokens";
import { Button } from "./Button";
import { EmptyState } from "./Layout";
import { Notice } from "./Notice";
import { useOnePress } from "./onePress";
import { useScreenFocus } from "./Screen";
import { Text } from "./Text";

/** Why the server's copy of a page could not be had ("busy": too many requests). */
export type Problem = "offline" | "busy" | "server";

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
 * On a page that could not be brought from the server: why, whether what is shown is the phone's
 * copy, and Try again. It is said when it appears, and said again when a press on Try again ends
 * the same way. When the page comes the notice goes, and its button with it: the screen reader is
 * moved to the page's heading, or where `onLoaded` puts it.
 *
 * It also asks by itself, as the internet is back and as the app comes to the front. Then nobody
 * pressed anything: a page that was empty until now is answered as Try again is; where the phone's
 * copy was shown, the reader may be anywhere in it and stays there, and is told that it is up to
 * date. That it still does not come is not said again.
 */
export function LoadProblem({
  problem,
  saved = false,
  load,
  onLoaded,
}: {
  problem: Problem;
  /** There is a copy on the phone, and it is what the page shows. */
  saved?: boolean;
  load: () => Promise<Problem | null>;
  onLoaded?: () => void;
}) {
  const t = useT();
  const screen = useScreenFocus();
  const shown = useWhenShown();
  const newPress = useOnePress();
  const [busy, setBusy] = useState(false);
  const text = t(
    problem === "offline"
      ? saved
        ? "offline.showingSaved"
        : "offline.nothingSaved"
      : problem === "busy"
        ? "site:auth.error.rateLimited"
        : saved
          ? "error.notUpdated"
          : "error.notLoaded",
  );
  useAnnounced(text);
  const asking = useRef(false);
  const pressed = useRef(false);
  const ask = async () => {
    // A press while it already asks is answered by that answer.
    if (asking.current) return;
    asking.current = true;
    const now = await load();
    const byHand = pressed.current;
    asking.current = pressed.current = false;
    setBusy(false);
    if (now) {
      // Another notice stands here by now, or the page was left: that one speaks for itself.
      if (byHand && now === problem && shown.current) announce(text);
      return;
    }
    if (!(screen?.inFront?.() ?? shown.current)) return;
    if (byHand || !saved) (onLoaded ?? (() => screen?.focusHeading(250)))();
    else announceAfterClosing(t("a11y.upToDate"));
  };
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  });
  const byItself = useCallback(() => void latest.current(), []);
  useBackInFront(byItself);
  useBackOnline(byItself, problem === "offline");
  const again = () => {
    if (!newPress()) return;
    pressed.current = true;
    setBusy(true);
    void ask();
  };
  return (
    <Notice
      testID="load-problem"
      tone={problem === "offline" ? "offline" : "error"}
      text={text}
      action={
        <Button
          testID="load-retry"
          variant="secondary"
          label={t("error.retry")}
          busy={busy}
          onPress={again}
        />
      }
    />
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
      if (!gone) return undefined;
      const unsaid = announceAfterClosing(gone);
      const unmoved = wasHere ? screen?.focusHeading(250) : undefined;
      return () => {
        unsaid();
        unmoved?.();
      };
    }, [gone, wasHere, screen]),
  );
  if (gone) return <EmptyState testID={testID} text={gone} />;
  return (
    <View style={{ paddingHorizontal: space.gutter }}>
      {problem ? (
        <LoadProblem problem={problem} load={load} onLoaded={() => undefined} />
      ) : (
        <Text variant="meta" tone="faint" accessibilityLiveRegion="polite">
          {t("site:common.loading")}
        </Text>
      )}
    </View>
  );
}
