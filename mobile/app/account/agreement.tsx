import { useState } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import { acceptAgreement, signOut } from "@/account";
import { ApiError } from "@/api/errors";
import { Button, Notice, Screen, Skeleton, TextActions } from "@/components";
import { confirmDeleteAccount } from "@/account/forms";
import { useT } from "@/i18n";
import { useAccountHeader } from "@/onboarding/gate";
import { useNav } from "@/routes/nav";
import { AgreementBlock, useAgreementDoc, type AgreementChecks } from "@/screens/AgreementBlock";
import { space } from "@/theme/tokens";

/**
 * The Agreement at the first sign-in in this app (or after a material change): accept to
 * use the account, or "Not now", which signs this phone out (reading never needs an account).
 */
export default function AgreementScreen() {
  const t = useT();
  // Signed out: a page of the landing (Back); inside the app: the 1.1 modal (Close).
  const header = useAccountHeader();
  const router = useNav();
  const { doc, loading, reload } = useAgreementDoc();
  const [checks, setChecks] = useState<AgreementChecks>({
    agreement: false,
    faith: false,
    guardian: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accept = async () => {
    if (!doc || busy) return;
    setBusy(true);
    setError(null);
    try {
      await acceptAgreement(doc);
      router.back();
      announceAfterClosing(doc.screen.accepted);
    } catch (e) {
      if (e instanceof ApiError && e.reason === "agreement_outdated") {
        await reload();
        setChecks({ agreement: false, faith: false, guardian: false });
        setError(t("account.agreementChanged"));
        announce(t("account.agreementChanged"));
      } else {
        const msg =
          e instanceof ApiError && e.code === "offline"
            ? t("account.offline")
            : t("site:auth.error.generic");
        setError(msg);
        announce(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={header}
      title={doc?.screen.title ?? t("profile.agreement")}
      titlePending={loading}
      testID="screen-agreement"
    >
      {loading ? <Skeleton what={t("profile.agreement")} layout="detail" /> : null}
      {error ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Notice tone="error" text={error} />
        </View>
      ) : null}
      {doc ? (
        <AgreementBlock
          doc={doc}
          checks={checks}
          onChecks={setChecks}
          askGuardian={false}
          busy={busy}
          onSubmit={() => void accept()}
        />
      ) : !loading ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Notice tone="offline" text={t("offline.nothingSaved")} />
        </View>
      ) : null}
      <View style={{ padding: space.gutter, paddingTop: space.wide }}>
        <TextActions>
          <Button
            variant="quiet"
            label={t("account.agreementNotNow")}
            testID="agreement-not-now"
            onPress={() => {
              void signOut().then(() => {
                router.back();
                announceAfterClosing(t("account.agreementHeldSignedOut"));
              });
            }}
          />
          {/* Deleting the account never waits for the Agreement (Apple and Google ask that it
            is always within reach). */}
          <Button
            variant="quiet"
            label={t("site:agreement.deleteInstead")}
            testID="agreement-delete-instead"
            onPress={() => confirmDeleteAccount(t, () => router.push("/account/delete"))}
          />
        </TextActions>
      </View>
    </Screen>
  );
}
