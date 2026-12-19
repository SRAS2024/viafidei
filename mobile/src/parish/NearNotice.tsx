import { useCallback } from "react";
import { Linking } from "react-native";

import { useInFront } from "@/a11y";
import { TryAgain, useAnchors } from "@/components";
import { useT } from "@/i18n";
import { offlineNow, useOfflineNow } from "@/offline/network";
import { useWhenShown } from "@/routes/whenShown";
import { mayLocate, nearProblemWords, type NearProblem } from "./near";

/** The button that looks for the parishes near the phone: the screen reader's place after it. */
export const LOCATOR = "use-my-location";

/**
 * Why there are no parishes near the phone, with what helps: Try again, or the phone's Settings.
 * Allowed there, the parishes are looked for as the member comes back, without another press.
 */
export function NearNotice({
  problem,
  locate,
}: {
  problem: NearProblem;
  locate: () => Promise<NearProblem | null | undefined>;
}) {
  const t = useT();
  const anchors = useAnchors();
  const inFront = useInFront();
  const offline = useOfflineNow();
  const settings = problem === "denied-final";
  useWhenShown(
    useCallback(() => {
      if (!settings) return;
      void mayLocate().then(async (may) => {
        if (may && (await locate()) === null && inFront()) anchors.jumpTo(LOCATOR);
      });
    }, [settings, locate, inFront, anchors]),
  );
  return (
    <TryAgain
      testID="near-problem"
      buttonTestID="locate-again"
      tone={
        problem === "denied" || settings || (problem === "offline" && offline) ? "offline" : "error"
      }
      problem={problem}
      // No answer came: offline or not as the phone is now (round 4); said as before, once.
      text={nearProblemWords(t, problem, offline)}
      sayKey={nearProblemWords(t, problem, true)}
      textNow={() => nearProblemWords(t, problem, offlineNow())}
      label={t(settings ? "parish.openSettings" : "site:parishes.locate.tryAgain")}
      again={async () => {
        if (!settings) return locate();
        await Linking.openSettings().catch(() => undefined);
        return null;
      }}
      onWorked={() => {
        // Settings opened over the app: nothing has moved here.
        if (!settings) anchors.jumpTo(LOCATOR);
      }}
    />
  );
}
