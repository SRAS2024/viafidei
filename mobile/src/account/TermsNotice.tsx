import { useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, AppState } from "react-native";

import { getAccountApi } from "@/api";
import { usePlayer } from "@/audio";
import { isActiveState } from "@/audio/nowPraying";
import { useT } from "@/i18n";
import { appIsActive } from "@/onboarding/landingMode";
import { whenWelcomeHeard } from "@/onboarding/welcome";
import { isTabRoot, useNav } from "@/routes/nav";
import { useAccount } from "@/store/account";
import { termsDue, useTerms } from "@/store/terms";

/** The tabs are seen, and their heading named, before the notice comes over them. */
export const TERMS_NOTICE_DELAY_MS = 1500;

function useAppActive(): boolean {
  const [active, setActive] = useState(() => appIsActive(AppState.currentState));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(appIsActive(s)));
    return () => sub.remove();
  }, []);
  return active;
}

/**
 * "The Terms & Conditions were updated" (1.4, design D8; the owner: members "will be notified
 * of any updates to terms and conditions"): a version that nobody has to agree to again is told
 * with the system's own alert, at launch or after a sign-in, once per version per account on
 * this device (src/store/terms.ts). The alert says the change in one line; Read opens the app's
 * own page, OK closes it. A version that must be agreed to opens its page instead (AccountGate).
 *
 * Never over a prayer: only on a tab's first page with nothing over it, no Pray along under
 * way, the app in front, and, after a sign-in, the welcome heard to its end. Until then it
 * waits. `ready`: the tabs show and the first entry is over. Mounted once, by the root.
 */
export function TermsNotice({ ready }: { ready: boolean }) {
  const t = useT();
  const router = useNav();
  const userId = useAccount((s) => s.user?.id ?? null);
  const held = useAccount((s) => s.agreementRequired);
  const version = useTerms((s) => termsDue(userId, s.standing, s.told));
  const onFirstPage = isTabRoot(useSegments() as readonly string[]);
  const praying = usePlayer((s) => isActiveState(s.state));
  const active = useAppActive();
  // The alert is up: nothing that changes meanwhile brings a second one over it.
  const up = useRef(false);
  const now = ready && !held && onFirstPage && !praying && active;
  useEffect(() => {
    if (!now || !userId || !version) return undefined;
    let still = true;
    const show = (summary: string | undefined) => {
      up.current = true;
      const heard = () => {
        up.current = false;
        useTerms.getState().tell(userId, version);
      };
      Alert.alert(
        t("terms.updated"),
        summary,
        [
          {
            text: t("terms.read"),
            onPress: () => {
              heard();
              router.push("/account/terms");
            },
          },
          { text: t("terms.ok"), style: "cancel", onPress: heard },
        ],
        // Android's Back or a tap beside it closes it as OK does.
        { cancelable: true, onDismiss: heard },
      );
    };
    const id = setTimeout(() => {
      void Promise.all([textOf(version, t.locale), whenWelcomeHeard()]).then(([doc]) => {
        // Without the text there is nothing to say yet: the next time a tab's first page opens.
        if (still && doc && !up.current) show(doc.changeSummary?.trim() || undefined);
      });
    }, TERMS_NOTICE_DELAY_MS);
    return () => {
      still = false;
      clearTimeout(id);
    };
  }, [now, userId, version, t, router]);
  return null;
}

/** The text of `version` in the reader's language, or null when it cannot be had now. */
async function textOf(version: string, locale: string) {
  const api = getAccountApi();
  const known = await api.agreementCheck(locale);
  if (known.doc?.version === version) return known.doc;
  // The one at hand is an earlier one: the server's own answer, past any kept copy.
  const { doc } = await api.agreementCheck(locale, true);
  return doc?.version === version ? doc : null;
}
