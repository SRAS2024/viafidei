import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, View } from "react-native";

import { announce } from "@/a11y";
import { locale as accountLocale } from "@/account";
import { getAccountApi } from "@/api";
import type { AgreementCheck, AgreementDoc } from "@/api/account";
import { Button, Checkbox, Text } from "@/components";
import { useT } from "@/i18n";
import { space } from "@/theme/tokens";

export type AgreementChecks = { agreement: boolean; faith: boolean; guardian: boolean };

/**
 * The clickwrap of docs/legal/implementation.md §4: lead, key points, "Read the Via Fidei
 * Agreement" (an in-app full-text screen), the boxes (unchecked to start), one button that
 * stays enabled. Pressing it with a box unchecked moves focus to the first unchecked box
 * and says "Check the boxes to continue." The words come from the server in the reader's
 * language (the English text governs).
 */
export function AgreementBlock({
  doc,
  checks,
  onChecks,
  askGuardian,
  submitLabel,
  busy,
  onSubmit,
}: {
  doc: AgreementDoc;
  checks: AgreementChecks;
  onChecks: (c: AgreementChecks) => void;
  askGuardian: boolean;
  submitLabel?: string;
  busy?: boolean;
  onSubmit: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const w = doc.screen;
  const agreementRef = useRef<ComponentRef<typeof View>>(null);
  const faithRef = useRef<ComponentRef<typeof View>>(null);
  const guardianRef = useRef<ComponentRef<typeof View>>(null);
  const press = () => {
    const missing = (["agreement", "faith", ...(askGuardian ? ["guardian"] : [])] as const).find(
      (k) => !checks[k as keyof AgreementChecks],
    );
    if (missing) {
      announce(w.missing || t("account.checkBoxes"));
      const node = (
        missing === "agreement" ? agreementRef : missing === "faith" ? faithRef : guardianRef
      ).current;
      if (node) setTimeout(() => AccessibilityInfo.sendAccessibilityEvent(node, "focus"), 350);
      return;
    }
    onSubmit();
  };
  return (
    <View style={{ paddingHorizontal: space.gutter, gap: space.close }} testID="agreement-block">
      <Text variant="lede">{w.lead}</Text>
      {doc.material && doc.changeSummary ? (
        <Text variant="note" testID="agreement-changes">
          {doc.changeSummary}
        </Text>
      ) : null}
      <Text variant="subsection" accessibilityRole="header">
        {w.keyPointsHeading}
      </Text>
      <View accessibilityRole="list" style={{ gap: space.tight }}>
        {w.keyPoints.map((p) => (
          <Text key={p} variant="note" accessibilityLabel={p}>
            {`•  ${p}`}
          </Text>
        ))}
      </View>
      <Button
        variant="secondary"
        label={w.read}
        testID="agreement-read"
        onPress={() => router.push("/account/agreement-text")}
      />
      {w.englishShown ? (
        <Text variant="meta" tone="faint">
          {w.englishShown}
        </Text>
      ) : null}
      <Checkbox
        ref={agreementRef}
        testID="check-agreement"
        label={w.agreementCheckbox}
        checked={checks.agreement}
        onChange={(v) => onChecks({ ...checks, agreement: v })}
      />
      <Checkbox
        ref={faithRef}
        testID="check-faith"
        label={w.faithCheckbox}
        checked={checks.faith}
        onChange={(v) => onChecks({ ...checks, faith: v })}
      />
      {askGuardian ? (
        <Checkbox
          ref={guardianRef}
          testID="check-guardian"
          label={t("account.age.guardian")}
          checked={checks.guardian}
          onChange={(v) => onChecks({ ...checks, guardian: v })}
        />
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
