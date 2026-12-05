import Link from "next/link";
import { AccountPage } from "@/components/profile/AccountPage";
import { readKeptFields } from "@/lib/auth/form-flash";
import { NETWORK_HELD_ERROR, networkHeldMinutesFromQuery } from "@/lib/auth/network-held";
import { safeNextPath } from "@/lib/auth/safe-next";
import { tPlural } from "@/lib/i18n/plural";
import { getTranslator } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translator";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Log in" };

/**
 * A held connection (many wrong passwords from it at any accounts): for how many
 * minutes, that the account itself is not locked, and what lets the member in now.
 */
function networkHeldMessage(t: Translator, locale: string, minutes: number): string {
  return t("auth.error.networkHeld", {
    duration: tPlural(t, locale, "auth.error.networkHeld.duration", minutes),
  });
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    next?: string | string[];
    notice?: string;
    registered?: string;
    minutes?: string | string[];
  }>;
}) {
  const { t, locale } = await getTranslator();
  const sp = await searchParams;
  // A value that could leave the site never reaches the form or its links.
  const next = safeNextPath(sp.next) ?? undefined;
  const failed =
    sp.error === "invalid" ||
    sp.error === "rate_limited" ||
    sp.error === "account_locked" ||
    sp.error === NETWORK_HELD_ERROR;
  const kept = failed ? await readKeptFields() : {};
  return (
    <AccountPage
      title={t("auth.signIn")}
      subtitle={t("auth.signInSubtitle")}
      links={
        <>
          <Link href="/forgot-password" className="vf-link-action">
            {t("auth.forgot")}
          </Link>
          {/* The page a gated control sent the visitor from comes along, so
              creating an account lands them back on it too. */}
          <Link
            href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}
            className="vf-link-action"
          >
            {t("auth.toRegister")}
          </Link>
        </>
      }
      note={t("auth.adminNotice")}
    >
      {sp.notice === "password_reset" ? (
        <p role="status" className="vf-notice mb-4">
          {t("auth.login.passwordReset")}
        </p>
      ) : null}
      {sp.registered === "1" ? (
        <p role="status" className="vf-notice mb-4">
          {t("auth.login.registered")}
        </p>
      ) : null}
      <LoginForm
        labels={{
          email: t("auth.email"),
          password: t("auth.password"),
          submit: t("auth.submitLogin"),
          show: t("auth.showPassword"),
          hide: t("auth.hidePassword"),
        }}
        next={next}
        email={kept.email}
        error={
          sp.error === "rate_limited"
            ? t("auth.error.rateLimited")
            : sp.error === "account_locked"
              ? t("auth.error.accountLocked")
              : sp.error === NETWORK_HELD_ERROR
                ? networkHeldMessage(t, locale, networkHeldMinutesFromQuery(sp.minutes))
                : failed
                  ? t("auth.invalid")
                  : undefined
        }
      />
    </AccountPage>
  );
}
