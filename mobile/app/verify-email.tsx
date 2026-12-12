import { Redirect } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { focusScreenReaderOn, useAnnounced, type ViewRef } from "@/a11y";
import { verifyEmailLink } from "@/account";
import {
  linkNeedsNewEmail,
  linkRefusalOf,
  linkRefusalText,
  linkRetryable,
  type LinkRefusal,
} from "@/account/verify";
import { Button, Notice, Screen, Skeleton } from "@/components";
import { usePageNavigation, type NavLike } from "@/explore/navigation";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { holdVerifyToken, releaseVerifyToken, useVerifyLink } from "@/routes/verifyLink";
import { VerifyResend } from "@/screens/VerifyResend";
import { useAccount } from "@/store/account";
import { space } from "@/theme/tokens";

type State = { kind: "verified" } | { kind: LinkRefusal };
type Result = { n: number; token: string; state: State };

/** The page is named 450 ms after it opens; the answer, however quick, takes the cursor after that. */
const ANSWER_FOCUS_MS = 550;

/** Whether the page right under this one is the code page (after Create account). */
function overTheCodePage(navigation: NavLike): boolean {
  type Routes = { routes: { name: string; state?: Routes }[] };
  const under = (navigation.getState() as Routes).routes.at(-2);
  return under?.name === "account" && under.state?.routes.at(-1)?.name === "verify-email";
}

/**
 * The verification email's "Verify email" link, opened in the app
 * (https://etviafidei.com/verify-email?token=…, docs/api-v1.md §7.6): the token is sent to
 * POST /auth/verify-email-link (no sign-in needed) and the answer said in the website's
 * words. The token was taken out of the address on the way in (src/routes/verifyLink.ts):
 * it is never in a route, stored or logged, and leaves memory once answered. Without one,
 * the code screen opens when signed in, else Today.
 */
export default function VerifyLinkScreen() {
  const t = useT();
  const router = useNav();
  const navigation = usePageNavigation();
  const pending = useVerifyLink((s) => s.pending);
  const signedIn = useAccount((s) => Boolean(s.user));
  const [result, setResult] = useState<Result | null>(null);
  const resultRef = useRef<ViewRef>(null);
  const left = useRef(false);

  // Each link that arrives (the screen may already be open when another comes).
  useEffect(() => {
    if (!pending) return;
    const token = pending.token;
    // Nothing to send: the redirect below leads on (and stays, should this screen remain).
    if (token === null) return;
    let live = true;
    const done = (state: State) => {
      if (!live) return;
      // Kept only while asking again could help (no answer came); otherwise it is gone.
      const again = state.kind !== "verified" && linkRetryable(state.kind);
      setResult({ n: pending.n, token: again ? token : "", state });
      releaseVerifyToken(pending.n);
    };
    verifyEmailLink(token).then(
      () => done({ kind: "verified" }),
      (e: unknown) => done({ kind: linkRefusalOf(e) }),
    );
    return () => {
      live = false;
    };
  }, [pending]);

  // The answer takes the screen reader's cursor (it is what the person came for).
  useEffect(() => {
    if (!result) return;
    return focusScreenReaderOn(resultRef, ANSWER_FOCUS_MS);
  }, [result]);

  // A link without a token (even while an old answer is shown): the code, or Today.
  const plain = pending !== null && pending.token === null;
  const checking = pending !== null && !plain && (!result || result.n !== pending.n);
  const state: State | "checking" | null = checking ? "checking" : (result?.state ?? null);
  // Said once the page has been named, which would cut it off; not at all when the answer is
  // there by then.
  const beingChecked = t("site:auth.verify.checking");
  useAnnounced(checking ? beingChecked : null);
  if (plain || !state) return <Redirect href={signedIn ? "/account/verify-email" : "/"} />;

  const title = t("site:auth.verify.title");
  if (state === "checking") {
    return (
      <Screen header="stack" title={title} testID="screen-verify-link">
        <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
          <Notice text={beingChecked} testID="verify-link-checking" />
          <Skeleton what={title} layout="detail" />
        </View>
      </Screen>
    );
  }

  const ok = state.kind === "verified";
  const resendHere = !ok && linkNeedsNewEmail(state.kind) && signedIn;
  const text = ok ? t("site:auth.verify.success") : linkRefusalText(t, state.kind, resendHere);
  const goOn = () => {
    // Pressed again while the page is on its way out: it has been left, and only once.
    if (left.current) return;
    left.current = true;
    // The code page this link was opened over has nothing left to ask: both go at once.
    if (ok && navigation && overTheCodePage(navigation)) {
      navigation.dispatch({ type: "POP", payload: { count: 2 } });
    } else if (router.canGoBack()) router.back();
    else router.replace("/");
  };
  return (
    <Screen header="stack" title={title} testID="screen-verify-link">
      <View style={{ paddingHorizontal: space.gutter, gap: space.gutter }}>
        <View ref={resultRef} accessible accessibilityLabel={text} testID="verify-link-result">
          <Notice tone={ok ? "info" : "error"} text={text} />
        </View>
        {resendHere ? (
          <VerifyResend
            testID="verify-link-resend"
            onVerified={() => result && setResult({ ...result, state: { kind: "verified" } })}
          />
        ) : null}
        {!ok && linkRetryable(state.kind) && result?.token ? (
          <Button
            variant="secondary"
            block
            label={t("error.retry")}
            testID="verify-link-retry"
            // The same link again, held in memory as before.
            onPress={() => holdVerifyToken(`/verify-email?token=${result.token}`)}
          />
        ) : null}
        <Button
          label={t("site:auth.verify.code.continue")}
          block
          testID="verify-link-continue"
          onPress={goOn}
        />
      </View>
    </Screen>
  );
}
