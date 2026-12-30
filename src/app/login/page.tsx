import Link from "next/link";
import { AccountPage } from "@/components/profile/AccountPage";
import { ArrivalNotice } from "@/components/ui/ArrivalNotice";
import { ACCOUNT_HELD_ERROR, accountHeldMessage } from "@/lib/auth/account-held";
import { readKeptFields } from "@/lib/auth/form-flash";
import { NETWORK_HELD_ERROR, networkHeldMinutesFromQuery } from "@/lib/auth/network-held";
import { safeNextPath } from "@/lib/auth/safe-next";
import { tPlural } from "@/lib/i18n/plural";
import { getTranslator } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translator";
import { SUPPORT_ADDRESS } from "@/lib/support/fields";
import { LoginForm } from "./LoginForm";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("auth.signIn") };
}

/** The words for what just brought the reader here, when there is something to say. */
function arrivalNotice(sp: { notice?: string; registered?: string }): string | null {
  switch (sp.notice) {
    case "password_reset":
      return "auth.login.passwordReset";
    // Settings > Log out of every device.
    case "logged_out_everywhere":
      return "account.logoutAll.done";
    case "login_ended":
      return "account.logoutAll.loginEnded";
    default:
      return sp.registered === "1" ? "auth.login.registered" : null;
  }
}

/**
 * A held connection (many wrong passwords from it at any accounts): for how many
 * minutes, that the account itself is not locked, and what lets the member in now.
 */
function networkHeldMessage(t: Translator, locale: string, minutes: number): string {
  return t("auth.error.networkHeld", {
    duration: tPlural(t, locale, "auth.error.networkHeld.duration", minutes),
  });
}

/** An account an admin has put on hold: the sentence, with support's address as a link. */
function HeldWords({ t }: { t: Translator }) {
  const [before, after] = accountHeldMessage(t).split(SUPPORT_ADDRESS);
  return (
    <>
      {before}
      <a href={`mailto:${SUPPORT_ADDRESS}`} className="vf-link">
        {SUPPORT_ADDRESS}
      </a>
      {after}
    </>
  );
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
  // Nothing typed was wrong, so it is no refusal of a field.
  const held = sp.error === ACCOUNT_HELD_ERROR;
  const kept = failed || held ? await readKeptFields() : {};
  const notice = arrivalNotice(sp);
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
      {held ? (
        <ArrivalNotice failed text={<HeldWords t={t} />} />
      ) : notice ? (
        <ArrivalNotice text={t(notice)} />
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
