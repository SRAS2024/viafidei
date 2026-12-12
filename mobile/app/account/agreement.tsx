import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { acceptAgreement, signOut } from "@/account";
import { agreementPageOpened } from "@/account/agreementPrompt";
import { confirmDeleteAccount } from "@/account/forms";
import type { AgreementDoc } from "@/api/account";
import { ApiError } from "@/api/errors";
import { Button, FormPanel, Notice, Screen, Skeleton, Text, TextActions } from "@/components";
import { TermsCheck } from "@/components/TermsCheck";
import { haptics } from "@/feedback/haptics";
import { useT, type MessageKey } from "@/i18n";
import { useAccountHeader } from "@/onboarding/gate";
import { useNav } from "@/routes/nav";
import { usePageNow } from "@/routes/usePageNow";
import { useAgreementDoc } from "@/screens/useAgreementDoc";
import { useAccount } from "@/store/account";
import { useTerms, type TermsStanding } from "@/store/terms";
import { space } from "@/theme/tokens";

/**
 * Pure and tested: what the page says first. A version that asks everybody again leaves no
 * earlier agreement that counts (`accepted` is null then, for a member who agreed to the one
 * before it and for one who never agreed): its own summary says what changed, as on the website.
 * While an earlier one still counts, only small versions came after it, and the last one's line
 * is what changed. Agreed to this very version on the website or another kind of device, nothing
 * has changed since. A small version's line is never given as the whole change to a member whose
 * agreement no longer counts.
 */
export function whatIsAsked(
  doc: Pick<AgreementDoc, "version" | "material" | "changeSummary">,
  standing: Pick<TermsStanding, "accepted"> | null,
): { updated: boolean; changes: string | null } {
  const accepted = standing?.accepted ?? null;
  if (accepted === doc.version) return { updated: false, changes: null };
  const tells = accepted !== null || doc.material;
  const changes = (tells && doc.changeSummary?.trim()) || null;
  return { updated: accepted !== null || changes !== null, changes };
}

/** Why the acceptance could not be saved, in the member's words. */
function refusalKey(e: unknown): MessageKey {
  if (e instanceof ApiError && e.code === "offline") return "account.offline";
  if (e instanceof ApiError && e.code === "rate_limited") return "site:auth.error.rateLimited";
  return "site:agreement.failed";
}

/**
 * The page for a member who must agree to the Terms & Conditions (1.4, design D7): after a new
 * version, or at the first sign-in in this app. What changed, the one agreement control,
 * Continue; or "Not now", which signs this phone out; or Delete my account instead.
 */
export default function AgreementScreen() {
  const t = useT();
  // Signed out: a page of the landing (Back); inside the app: the 1.1 modal (Close).
  const header = useAccountHeader();
  const router = useNav();
  // As the page opened: agreeing changes it, and what the page says stays while it closes.
  const [standing] = useState(() => {
    const known = useTerms.getState().standing;
    return known && known.userId === useAccount.getState().user?.id ? known : null;
  });
  const { doc, loading, reload } = useAgreementDoc(standing?.required ? standing.version : null);
  // The text the box was ticked for (its sha256): another one is agreed to by the member again.
  const [agreedTo, setAgreedTo] = useState<string | null>(null);
  const agreed = doc !== null && agreedTo === doc.sha256;
  const [boxError, setBoxError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"accept" | "leave" | null>(null);
  const [asking, setAsking] = useState(false);
  const boxRef = useRef<ViewRef>(null);
  // A second press while the first is on its way does nothing (a press can come before the
  // button is drawn busy), and none does once the page is going.
  const working = useRef(false);
  // The text the server has just said is no longer the current one (its sha256).
  const outdated = useRef<string | null>(null);
  const pageNow = usePageNow();
  useEffect(() => agreementPageOpened(), []);
  // Its work was done while another page stood over it (the email's link): it goes as that closes.
  const goes = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (goes.current) router.back();
    }, [router]),
  );

  const { updated, changes } = doc ? whatIsAsked(doc, standing) : { updated: false, changes: null };

  /**
   * The box takes the cursor and says why with its own name; under another page, or closed
   * meanwhile, it is said once the page in front has been named.
   */
  const refuse = (text: string) => {
    haptics.error();
    setBoxError(text);
    if (pageNow() === "open") focusScreenReaderOn(boxRef);
    else announceAfterClosing(text);
  };
  /** What stops the page as a whole is said where it is drawn, above the button. */
  const fail = (text: string) => {
    haptics.error();
    if (pageNow() === "gone") announceAfterClosing(text);
    else setError(text);
  };
  /**
   * The page has done its work and goes, busy until it has: never a page that has been opened
   * over it instead. Signed out over the tabs, the sign-in wall takes it away by itself
   * (useSignOutExit); closed already, nothing else goes.
   */
  const leave = (said?: string) => {
    const wall = header === "modal" && !useAccount.getState().user;
    const now = pageNow();
    if (!wall && now === "open") router.back();
    goes.current = !wall && now === "covered";
    if (said) announceAfterClosing(said);
  };

  /** Records the acceptance. False: the member has something to do here, and has been told. */
  const accept = async (text: AgreementDoc): Promise<boolean> => {
    if (outdated.current !== text.sha256) {
      try {
        await acceptAgreement(text);
        haptics.success();
        leave(t("terms.accepted"));
        return true;
      } catch (e) {
        // The server has ended this login: there is nobody here to agree.
        if (!useAccount.getState().user) {
          leave();
          return true;
        }
        if (!(e instanceof ApiError) || e.reason !== "agreement_outdated") {
          fail(t(refusalKey(e)));
          return false;
        }
        outdated.current = text.sha256;
      }
    }
    // The server has a newer text. It is shown first, and agreed to by the member, not by us.
    const { doc: now } = await reload();
    if (now && now.sha256 !== text.sha256) refuse(t("account.agreementChanged"));
    else fail(t("terms.notLoaded"));
    return false;
  };
  const submit = async () => {
    if (!doc || working.current) return;
    setError(null);
    setBoxError(null);
    if (!agreed) return refuse(t("account.checkThisBox"));
    working.current = true;
    setBusy("accept");
    if (await accept(doc)) return;
    working.current = false;
    setBusy(null);
  };

  const notNow = async () => {
    if (working.current) return;
    working.current = true;
    setBusy("leave");
    // This phone forgets the account whatever the server answers, and the landing says why.
    await signOut("account.agreementHeldSignedOut").catch(() => undefined);
    leave();
  };

  /** The text could not be loaded: asked for again, the button staying where it is. */
  const load = async () => {
    if (asking) return;
    setAsking(true);
    setError(null);
    const { doc: now } = await reload().finally(() => setAsking(false));
    // Here at last, the page is named again (its title waited for it). Not yet: a notice that
    // says the same words again is not heard by itself, so they are said.
    if (!now && pageNow() === "open") announce(t("terms.notLoaded"));
  };

  return (
    <Screen
      header={header}
      title={t(updated ? "terms.updated" : "terms.title")}
      titlePending={!doc}
      testID="screen-agreement"
    >
      {loading ? <Skeleton what={t("terms.title")} layout="detail" /> : null}
      {doc ? (
        <>
          <View
            style={{
              paddingHorizontal: space.gutter,
              paddingBottom: space.close,
              gap: space.tight,
            }}
          >
            {changes ? (
              <>
                <Text variant="subsection" accessibilityRole="header">
                  {t("terms.whatChanged")}
                </Text>
                <Text variant="body" lang={doc.locale} testID="agreement-changes">
                  {changes}
                </Text>
              </>
            ) : (
              <Text variant="body" testID="agreement-ask">
                {t("terms.ask")}
              </Text>
            )}
          </View>
          <FormPanel>
            <TermsCheck
              ref={boxRef}
              checked={agreed}
              busy={busy !== null}
              error={boxError}
              onChange={(v) => {
                setAgreedTo(v ? doc.sha256 : null);
                setBoxError(null);
              }}
            />
            {error ? <Notice live tone="error" text={error} testID="agreement-error" /> : null}
            <Button
              label={t("account.continue")}
              busy={busy === "accept"}
              disabled={busy !== null}
              testID="agreement-submit"
              onPress={() => void submit()}
            />
          </FormPanel>
        </>
      ) : loading ? null : (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Notice
            live
            tone="error"
            text={t("terms.notLoaded")}
            testID="agreement-not-loaded"
            action={
              <Button
                variant="secondary"
                label={t("error.retry")}
                busy={asking}
                testID="agreement-try-again"
                onPress={() => void load()}
              />
            }
          />
        </View>
      )}
      <View style={{ padding: space.gutter, paddingTop: space.wide }}>
        <TextActions>
          <Button
            variant="quiet"
            label={t("account.agreementNotNow")}
            busy={busy === "leave"}
            disabled={busy !== null}
            testID="agreement-not-now"
            onPress={() => void notNow()}
          />
          {/* Deleting the account never waits for the Terms & Conditions (Apple and Google ask
              that it is always within reach). */}
          <Button
            variant="quiet"
            label={t("site:agreement.deleteInstead")}
            disabled={busy !== null}
            testID="agreement-delete-instead"
            onPress={() => confirmDeleteAccount(t, () => router.push("/account/delete"))}
          />
        </TextActions>
      </View>
    </Screen>
  );
}
