import { useEffect, useRef } from "react";
import { Alert } from "react-native";

import { getAccountApi } from "@/api";
import { useT } from "@/i18n";
import { whenWelcomeHeard } from "@/onboarding/welcome";
import { useNav } from "@/routes/nav";
import { useAccount } from "@/store/account";
import { lastAgreedTo, termsDue, useTerms } from "@/store/terms";
import { changesSince, changesText } from "./termsChanges";
import { useCalmMoment } from "./useCalmMoment";

/** The tabs are seen, and their heading named, before the notice comes over them. */
export const TERMS_NOTICE_DELAY_MS = 1500;

/**
 * "The Terms & Conditions were updated" (1.4, design D8; the owner: members "will be notified
 * of any updates to terms and conditions"): a version that nobody has to agree to again is told
 * with the system's own alert, at launch or after a sign-in, once per version per account on
 * this device (src/store/terms.ts). The alert says in a line what changed, or what each version
 * changed since the one the member agreed to; Read opens the app's own page, OK closes it. A
 * version that must be agreed to opens its page instead (AccountGate).
 *
 * It comes at a calm moment (useCalmMoment), and, after a sign-in, once the welcome was heard to
 * its end. Mounted once, by the root.
 */
export function TermsNotice({ ready }: { ready: boolean }) {
  const t = useT();
  const router = useNav();
  const userId = useAccount((s) => s.user?.id ?? null);
  const held = useAccount((s) => s.agreementRequired);
  const version = useTerms((s) => termsDue(userId, s.standing, s.told));
  const calm = useCalmMoment(ready);
  // The alert is up: nothing that changes meanwhile brings a second one over it.
  const up = useRef(false);
  const now = calm && !held;
  useEffect(() => {
    if (!now || !userId || !version) return undefined;
    let still = true;
    const show = (what: string | null) => {
      up.current = true;
      const heard = () => {
        up.current = false;
        useTerms.getState().tell(userId, version);
      };
      Alert.alert(
        t("terms.updated"),
        what ?? undefined,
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
        if (!still || !doc || up.current) return;
        const agreed = lastAgreedTo(userId, useTerms.getState());
        show(changesText(changesSince(doc, agreed), t.locale));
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
