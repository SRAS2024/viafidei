import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, View } from "react-native";

import { announce } from "@/a11y";
import { locale as accountLocale } from "@/account";
import { AGE_ADULT } from "@/account/messages";
import { getAccountApi } from "@/api";
import {
  englishShownNote,
  visibleKeyPoints,
  type AgreementCheck,
  type AgreementDoc,
} from "@/api/account";
import { Button, Checkbox, FormPanel, Text } from "@/components";
import { useT } from "@/i18n";
import { space } from "@/theme/tokens";

export type AgreementChecks = { agreement: boolean; faith: boolean; guardian: boolean };

/**
 * The clickwrap of docs/legal/implementation.md §4: lead, key points, "Read the Via Fidei
 * Agreement" (an in-app full-text screen), the boxes (unchecked to start), one button that
 * stays enabled. Pressing it with a box unchecked says "Check the boxes to continue.", shows
 * an error right under each box still unchecked (spoken with that box), and moves focus to
 * the first one; ticking a box clears its error. The words come from the server in the
 * reader's language (the English text governs). The apps never mention giving: the key
 * point about gifts is left out (by the server for the apps, and here by its id as well).
 */
export function AgreementBlock({
  doc,
  checks,
  onChecks,
  askGuardian,
  submitLabel,
  busy,
  nudge = 0,
  onSubmit,
}: {
  doc: AgreementDoc;
  checks: AgreementChecks;
  onChecks: (c: AgreementChecks) => void;
  askGuardian: boolean;
  submitLabel?: string;
  busy?: boolean;
  /** Raised by the screen when the server refused for a box: the cursor goes to it. */
  nudge?: number;
  onSubmit: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const w = doc.screen;
  const agreementRef = useRef<ComponentRef<typeof View>>(null);
  const faithRef = useRef<ComponentRef<typeof View>>(null);
  const guardianRef = useRef<ComponentRef<typeof View>>(null);
  // Set once "Agree and continue" was pressed with a box unchecked (or the server asked for
  // the guardian's box): from then on each unchecked box shows why it is needed.
  const [tried, setTried] = useState(false);
  const firstMissing = () =>
    (["agreement", "faith", ...(askGuardian ? ["guardian"] : [])] as const).find(
      (k) => !checks[k as keyof AgreementChecks],
    );
  const focusBox = (missing: string) => {
    const node = (
      missing === "agreement" ? agreementRef : missing === "faith" ? faithRef : guardianRef
    ).current;
    if (node) setTimeout(() => AccessibilityInfo.sendAccessibilityEvent(node, "focus"), 350);
  };
  const press = () => {
    const missing = firstMissing();
    if (missing) {
      setTried(true);
      announce(w.missing || t("account.checkBoxes"));
      focusBox(missing);
      return;
    }
    onSubmit();
  };
  const lastNudge = useRef(nudge);
  useEffect(() => {
    if (nudge === lastNudge.current) return;
    lastNudge.current = nudge;
    setTried(true);
    const missing = firstMissing();
    if (missing) focusBox(missing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nudge]);
  return (
    <View style={{ paddingHorizontal: space.gutter, gap: space.gutter }} testID="agreement-block">
      <Text variant="lede">{w.lead}</Text>
      {doc.material && doc.changeSummary ? (
        <Text variant="note" testID="agreement-changes">
          {doc.changeSummary}
        </Text>
      ) : null}
      <Text variant="subsection" accessibilityRole="header">
        {w.keyPointsHeading}
      </Text>
      <View accessibilityRole="list" style={{ gap: space.tight }} testID="agreement-key-points">
        {visibleKeyPoints(w).map((p, i) => (
          // A hanging bullet: every line of a point starts at the same edge.
          <View
            key={p.id ?? `${i}:${p.text}`}
            accessible
            accessibilityLabel={p.text}
            style={{ flexDirection: "row", gap: space.tight }}
          >
            <Text variant="note" tone="faint" aria-hidden style={{ width: 12 }}>
              •
            </Text>
            <Text variant="note" style={{ flex: 1 }}>
              {p.text}
            </Text>
          </View>
        ))}
      </View>
      <Button
        variant="secondary"
        label={w.read}
        testID="agreement-read"
        onPress={() => router.push("/account/agreement-text")}
      />
      {englishShownNote(doc) ? (
        <Text variant="meta" tone="faint" testID="agreement-english-shown">
          {englishShownNote(doc)}
        </Text>
      ) : null}
      <FormPanel inset={false}>
        <Checkbox
          ref={agreementRef}
          testID="check-agreement"
          label={w.agreementCheckbox}
          checked={checks.agreement}
          error={tried && !checks.agreement ? t("account.checkThisBox") : null}
          onChange={(v) => onChecks({ ...checks, agreement: v })}
        />
        <Checkbox
          ref={faithRef}
          testID="check-faith"
          label={w.faithCheckbox}
          checked={checks.faith}
          error={tried && !checks.faith ? t("account.checkThisBox") : null}
          onChange={(v) => onChecks({ ...checks, faith: v })}
        />
        {askGuardian ? (
          <>
            <Text variant="note" testID="guardian-note">
              {t("site:auth.age.parentNeeded", { adult: AGE_ADULT })}
            </Text>
            <Checkbox
              ref={guardianRef}
              testID="check-guardian"
              label={t("site:auth.age.parentConsent")}
              checked={checks.guardian}
              error={tried && !checks.guardian ? t("site:auth.age.parentMissing") : null}
              onChange={(v) => onChecks({ ...checks, guardian: v })}
            />
          </>
        ) : null}
        <Text variant="meta" tone="faint">
          {w.englishGoverns}
        </Text>
        <Button
          label={submitLabel ?? w.submit}
          busy={busy}
          testID="agreement-submit"
          onPress={press}
        />
      </FormPanel>
    </View>
  );
}

/**
 * The current Agreement for the reader's language, or null while the live API lacks it.
 * `state` says whether that is known ("absent") or the server could not be asked
 * ("unknown"); `reload` asks again and resolves with the new answer.
 */
export function useAgreementDoc(): {
  doc: AgreementDoc | null;
  state: AgreementCheck["state"];
  loading: boolean;
  reload: () => Promise<AgreementCheck>;
} {
  const [check, setCheck] = useState<AgreementCheck & { loading: boolean }>({
    doc: null,
    state: "unknown",
    loading: true,
  });
  const live = useRef(true);
  const load = useCallback(async (fresh: boolean) => {
    const c = await getAccountApi().agreementCheck(accountLocale(), fresh);
    if (live.current) setCheck({ ...c, loading: false });
    return c;
  }, []);
  useEffect(() => {
    live.current = true;
    void load(false);
    return () => {
      live.current = false;
    };
  }, [load]);
  return { ...check, reload: () => load(true) };
}
