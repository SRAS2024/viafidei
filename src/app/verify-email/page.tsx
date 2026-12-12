import Link from "next/link";
import { AccountPage } from "@/components/profile/AccountPage";
import { liveVerificationKind, requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth/safe-next";
import { verifyEmailPagePath } from "@/lib/auth/verify-email-path";
import { VERIFY_EMAIL_TRIES_LEFT_KEY } from "@/lib/i18n/dictionaries/verify-email";
import { getTranslator } from "@/lib/i18n/server";
import { logPageError } from "@/lib/observability/page-errors";
import {
  VerifyCodeForm,
  type CodeErrorKind,
  type VerifyCodeArrival,
  type VerifyLead,
} from "./VerifyCodeForm";
import { VerifyEmailClient } from "./VerifyEmailClient";

// Reads the session (cookies) and the query, so it is never prerendered.
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("auth.verify.title") };
}

type Query = Partial<
  Record<"token" | "next" | "sent" | "verified" | "error" | "resent" | "resend", string | string[]>
>;

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? "";

const CODE_ERRORS: ReadonlySet<string> = new Set<Exclude<CodeErrorKind, "format">>([
  "invalid_code",
  "expired",
  "too_many_tries",
  "rate_limited",
  "error",
]);

/** "… You have {count} tries left." in each plural category the reader's language has. */
function triesLeftTemplates(dict: Record<string, string>): Record<string, string> {
  const prefix = `${VERIFY_EMAIL_TRIES_LEFT_KEY}.`;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(dict)) {
    if (key.startsWith(prefix)) out[key.slice(prefix.length)] = value;
  }
  return out;
}

/** What a plain post of the page's forms came back with (src/lib/auth/verify-email-path.ts). */
function arrivalFrom(query: Query): VerifyCodeArrival | null {
  const error = first(query.error);
  if (CODE_ERRORS.has(error)) {
    return { kind: "code_error", reason: error as Exclude<CodeErrorKind, "format"> };
  }
  if (first(query.resent) === "1") return { kind: "resent" };
  const resend = first(query.resend);
  if (resend === "rate_limited" || resend === "not_sent")
    return { kind: "resend_error", reason: resend };
  return null;
}

/**
 * Verify email. Three ways in:
 *  - the email's "Verify email" link (?token=…): verified in the browser, no sign-in needed
 *    (when the Via Fidei app is installed, the link opens the app instead: src/lib/app-links.ts);
 *  - right after sign-up, and from the "not verified" notice: "We have sent a verification
 *    email to <address>. Open it and select “Verify email”, or enter the 6-digit code below.",
 *    the code field, Verify, Resend, and "Not now";
 *  - signed out with no link: a word on logging in first.
 */
/**
 * What the page leads with: "We have sent …" while an email with a code is live; the
 * email could not be sent (`?sent=0`, carried through the page's own plain posts); a live
 * email from before codes, with its link only; or nothing live, when the way on is Resend:
 * every email is past its 24 hours, or none was ever sent (an app's sign-up on a day when
 * the automatic emails were used up). The two look the same here, so the words cover both.
 */
async function leadFor(userId: string, notSent: boolean): Promise<VerifyLead> {
  if (notSent) return "notSent";
  try {
    const live = await liveVerificationKind(userId);
    return live === "code" ? "sent" : live === "link" ? "linkOnly" : "expired";
  } catch (error) {
    logPageError({ route: "/verify-email", entityType: "EmailVerificationToken", error });
    return "sent";
  }
}

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { t, locale, dict } = await getTranslator();
  const query = await searchParams;
  const token = first(query.token);
  const asked = safeNextPath(first(query.next) || null);
  const next = asked ?? "/profile";

  if (token) {
    return (
      <AccountPage
        title={t("auth.verify.title")}
        links={
          <Link href="/profile" className="vf-link-action">
            {t("nav.profile")}
          </Link>
        }
      >
        <VerifyEmailClient
          token={token}
          labels={{
            checking: t("auth.verify.checking"),
            success: t("auth.verify.success"),
            invalid: t("auth.verify.invalidToken"),
            expired: t("auth.verify.expiredToken"),
            used: t("auth.verify.usedToken"),
            rateLimited: t("auth.verify.code.rateLimited"),
            error: t("auth.verify.code.error"),
          }}
        />
      </AccountPage>
    );
  }

  let user: Awaited<ReturnType<typeof requireUser>> = null;
  try {
    user = await requireUser();
  } catch (error) {
    logPageError({ route: "/verify-email", entityType: "User", error });
  }

  if (!user) {
    return (
      <AccountPage
        title={t("auth.verify.title")}
        links={
          <Link
            href={`/login?next=${encodeURIComponent(verifyEmailPagePath({ next: asked }))}`}
            className="vf-link-action"
          >
            {t("nav.login")}
          </Link>
        }
      >
        <p className="vf-verify-lead">{t("auth.verify.code.signIn")}</p>
      </AccountPage>
    );
  }

  if (user.emailVerifiedAt) {
    return (
      <AccountPage title={t("auth.verify.title")}>
        <p role="status" className="vf-notice">
          {first(query.verified) === "1"
            ? t("auth.verify.success")
            : t("auth.verify.alreadyVerified")}
        </p>
        <div className="vf-account-links">
          <Link href={next} className="vf-link-action">
            {t("auth.verify.code.continue")}
          </Link>
        </div>
      </AccountPage>
    );
  }

  return (
    <AccountPage title={t("auth.verify.title")}>
      <VerifyCodeForm
        email={user.email}
        next={next}
        lead={await leadFor(user.id, first(query.sent) === "0")}
        locale={locale}
        arrival={arrivalFrom(query)}
        labels={{
          sent: t("auth.verify.code.sent"),
          notSent: t("auth.verify.code.notSent"),
          leadLinkOnly: t("auth.verify.code.leadLinkOnly"),
          leadExpired: t("auth.verify.code.leadExpired"),
          label: t("auth.verify.code.label"),
          submit: t("auth.verify.code.submit"),
          format: t("auth.verify.code.format"),
          wrong: t("auth.verify.code.wrong"),
          wrongLeft: triesLeftTemplates(dict),
          expired: t("auth.verify.code.expired"),
          tooManyTries: t("auth.verify.code.tooManyTries"),
          rateLimited: t("auth.verify.code.rateLimited"),
          error: t("auth.verify.code.error"),
          success: t("auth.verify.success"),
          alreadyVerified: t("auth.verify.alreadyVerified"),
          resend: t("auth.verify.resend"),
          resent: t("auth.verify.code.resent"),
          resendRateLimited: t("auth.verify.resendRateLimited"),
          resendDeliveryFailed: t("auth.verify.resendDeliveryFailed"),
          resendError: t("auth.verify.resendError"),
          later: t("auth.verify.code.later"),
          continue: t("auth.verify.code.continue"),
        }}
      />
    </AccountPage>
  );
}
