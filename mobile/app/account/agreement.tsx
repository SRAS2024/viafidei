import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { acceptAgreement, signOut } from "@/account";
import { agreementPageOpened } from "@/account/agreementPrompt";
import { confirmDeleteAccount } from "@/account/forms";
import { changeDay, changesSince, type TermsChange } from "@/account/termsChanges";
import type { AgreementDoc } from "@/api/account";
import { ApiError } from "@/api/errors";
import { Button, FormPanel, Notice, Screen, Skeleton, Text, TextActions } from "@/components";
import { TermsCheck } from "@/components/TermsCheck";
import { haptics } from "@/feedback/haptics";
import { useT, type MessageKey } from "@/i18n";
import { offlineNow, useOfflineNow } from "@/offline/network";
import { useAccountHeader } from "@/onboarding/gate";
import { useNav } from "@/routes/nav";
import { useOnceLinkIsLeft, usePageNow } from "@/routes/usePageNow";
import { useAgreementDoc } from "@/screens/useAgreementDoc";
import { useAccount } from "@/store/account";
import { lastAgreedTo, useTerms } from "@/store/terms";
import { space } from "@/theme/tokens";

/**
 * Pure and tested: what the page says first. `agreed`: the version the member agreed to last, as
 * far as the server or this device knows (src/store/terms.ts). Everything that changed since then
 * is told (src/account/termsChanges.ts). Agreed to this very version on the website or another
 * kind of device, nothing has changed since.
 */
export function whatIsAsked(
  doc: Parameters<typeof changesSince>[0],
  agreed: string | null,
): { updated: boolean; changes: TermsChange[] } {
  const changes = changesSince(doc, agreed);
  const earlier = agreed !== null && agreed < doc.version;
  return { updated: earlier || changes.length > 0, changes };
}

/**
 * Why the acceptance could not be saved, in the member's words. No answer came: offline only while
 * the phone is (round 4); online, Via Fidei is not answering.
 */
function refusalKey(e: unknown): MessageKey {
  if (e instanceof ApiError && e.code === "offline") {
    return offlineNow() ? "account.offline" : "noAnswer.tryAgain";
  }
  if (e instanceof ApiError && e.code === "rate_limited") return "site:auth.error.rateLimited";
  return "site:agreement.failed";
}

/**
 * The text could not be had: "Check your connection" only while the phone is offline (`offline`,
 * src/offline/network.ts); online it could not be had from Via Fidei (round 4, round 2).
 */
const notLoadedKey = (offline: boolean): MessageKey =>
  offline ? "terms.notLoaded" : "noAnswer.termsNotLoaded";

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
  const [{ asked, agreedBefore }] = useState(() => {
    const me = useAccount.getState().user?.id ?? null;
    const terms = useTerms.getState();
    const known = terms.standing?.userId === me ? terms.standing : null;
    return {
      asked: known?.required ? known.version : null,
      agreedBefore: lastAgreedTo(me, terms),
    };
  });
  const { doc, loading, reload } = useAgreementDoc(asked);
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
  const onceLinkIsLeft = useOnceLinkIsLeft();
  const offline = useOfflineNow();
  useEffect(() => agreementPageOpened(), []);

  const { updated, changes } = doc
    ? whatIsAsked(doc, agreedBefore)
    : { updated: false, changes: [] };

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
   * The page has done its work and goes, busy until it has: itself, never a page that stands over
   * it. Signed out over the tabs, the sign-in wall takes it away by itself (useSignOutExit);
   * closed already, nothing else goes.
   */
  const leave = (said?: string) => {
    const wall = header === "modal" && !useAccount.getState().user;
    if (!wall) {
      onceLinkIsLeft(() => {
        if (pageNow() === "open") router.back();
      });
    }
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
    else fail(t(notLoadedKey(offlineNow())));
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
    if (!now && pageNow() === "open") announce(t(notLoadedKey(offlineNow())));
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
            {changes.length ? (
              <>
                <Text variant="subsection" accessibilityRole="header">
                  {t("terms.whatChanged")}
                </Text>
                {changes.map((change) => (
                  <View key={change.version}>
                    {/* Of one change there is nothing to tell it apart from. */}
                    {changes.length > 1 ? (
                      <Text variant="note" tone="soft">
                        {changeDay(change, t.locale)}
                      </Text>
                    ) : null}
                    <Text variant="body" lang={doc.locale} testID="agreement-changes">
                      {change.summary}
                    </Text>
                  </View>
                ))}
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
            {error ? (
              <Notice live="anywhere" tone="error" text={error} testID="agreement-error" />
            ) : null}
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
            text={t(notLoadedKey(offline))}
            // Said once as it comes; a change of the network alone is drawn, not said.
            sayKey={t(notLoadedKey(true))}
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
