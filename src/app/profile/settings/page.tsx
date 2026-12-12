import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getTranslator } from "@/lib/i18n/server";
import { keptInBrowserLabels, loggedOutLabels } from "@/components/profile/logged-out-labels";
import { ProfileBackLink } from "@/components/profile/ProfileBackLink";
import { ArrivalNotice } from "@/components/ui/ArrivalNotice";
import { PageHero } from "@/components/ui/PageHero";
import { LOCALE_COOKIE_NAME } from "@/lib/i18n/cookie";
import { LOCALE_LABELS, SUPPORTED_LOCALES, isSupportedLocale } from "@/lib/i18n/locales";
import {
  CHURCH_GROUPS,
  churchLabelKey,
  traditionLabelKey,
} from "@/lib/content-shared/calendar/churches";
import { getChurchCookieValue } from "@/lib/i18n/rite-cookie";
import { calendarChoiceFor } from "@/lib/calendar/preference";
import { getThemeCookieValue } from "@/lib/i18n/theme-cookie";
import { ThemeAppearancePicker } from "./ThemeAppearancePicker";
import { RitePicker } from "./RitePicker";
import { AudioVoicePicker } from "./AudioVoicePicker";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { DeleteAccountForm } from "./DeleteAccountForm";
import { LogOutEverywhere } from "./LogOutEverywhere";
import { NOT_READY } from "./not-ready";
import { getProfileForUser } from "@/lib/data/profile";
import { voiceOrDefault } from "@/lib/pray-along/voice-choice";
import { UnverifiedEmailNotice } from "@/components/profile/UnverifiedEmailNotice";
import { logPageError } from "@/lib/observability/page-errors";

// Reads the auth session (cookies), so it can never be statically prerendered.
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("profile.tab.settings") };
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  // Settings is signed-in only — anonymous visitors are bounced to login.
  let user: Awaited<ReturnType<typeof requireUser>> = null;
  try {
    user = await requireUser();
  } catch (err) {
    logPageError({ route: "/profile/settings", entityType: "User", error: err });
  }
  if (!user) redirect("/login?next=/profile/settings");
  const { t } = await getTranslator();
  const { notice } = await searchParams;
  const loggedOut = loggedOutLabels(t);

  // The theme in effect right now, which is what the two buttons must show as
  // chosen: the cookie first, as the page itself renders by it, then the profile.
  const initialTheme = await getThemeCookieValue();
  // The account's choice first (it follows the member), then this browser's.
  const savedCalendar = user ? await calendarChoiceFor(user.id) : null;
  const initialRite = savedCalendar?.church ?? (await getChurchCookieValue());
  // The language the reader chose, or none: "Automatic" is a real choice, and the
  // menu has to show which of them is in effect.
  const chosenLocale = (await cookies()).get(LOCALE_COOKIE_NAME)?.value ?? "";
  const initialLocale = isSupportedLocale(chosenLocale) ? chosenLocale : "";
  // The pray-along voice saved on the profile; never chosen is the default (female).
  const initialVoice = voiceOrDefault(
    (await getProfileForUser(user.id).catch(() => null))?.audioVoice,
  );

  return (
    <div className="vf-column">
      <ProfileBackLink label={t("common.back")} />
      <PageHero eyebrow={t("profile.title")} title={t("profile.tab.settings")} />
      {notice === NOT_READY ? <ArrivalNotice text={t("account.notReady")} failed /> : null}

      <div className="vf-panel-list">
        {!user.emailVerifiedAt ? (
          <UnverifiedEmailNotice
            codeHref={`/verify-email?next=${encodeURIComponent("/profile/settings")}`}
            labels={{
              notice: t("auth.verify.unverifiedNotice"),
              enterCode: t("auth.verify.code.enterCode"),
              resend: t("auth.verify.resend"),
              sent: t("auth.verify.resendSent"),
              rateLimited: t("auth.verify.resendRateLimited"),
              deliveryFailed: t("auth.verify.resendDeliveryFailed"),
              error: t("auth.verify.resendError"),
              ...loggedOut,
            }}
          />
        ) : null}
        {/* Profile section */}
        <section className="vf-panel">
          <h2 className="vf-subhead">{t("profile.settings.section.profile")}</h2>
          <p className="vf-panel-text mt-0">{t("profile.settings.section.profile.body")}</p>
          <div className="vf-panel-actions">
            <Link href="/profile" className="vf-btn vf-btn-sm vf-btn-ghost">
              {t("profile.settings.openProfile")}
            </Link>
          </div>
        </section>

        {/* Language section */}
        <section className="vf-panel">
          <h2 className="vf-subhead">{t("profile.settings.section.language")}</h2>
          <form method="post" action="/api/settings/locale">
            <label className="vf-label" htmlFor="locale">
              {t("profile.settings.language")}
            </label>
            <select
              id="locale"
              name="locale"
              className="vf-input"
              defaultValue={initialLocale}
              aria-describedby="locale-hint"
            >
              <option value="">{t("common.languageAuto")}</option>
              {SUPPORTED_LOCALES.map((loc) => (
                <option key={loc} value={loc}>
                  {LOCALE_LABELS[loc]}
                </option>
              ))}
            </select>
            <p id="locale-hint" className="vf-fineprint mt-1.5">
              {t("profile.settings.languageHint")}
            </p>
            <div className="vf-panel-actions">
              <button type="submit" className="vf-btn vf-btn-sm vf-btn-primary">
                {t("common.save")}
              </button>
            </div>
          </form>
        </section>

        {/* Appearance section */}
        <section className="vf-panel">
          <h2 className="vf-subhead">{t("profile.settings.section.appearance")}</h2>
          <p className="vf-panel-text mt-0">{t("profile.settings.section.appearance.body")}</p>
          <div className="mt-3">
            <ThemeAppearancePicker
              initialTheme={initialTheme}
              labels={{
                light: t("profile.settings.appearance.light"),
                dark: t("profile.settings.appearance.dark"),
                heading: t("profile.settings.theme"),
              }}
            />
          </div>
        </section>

        {/* Audio section: the voice that prays along */}
        <section className="vf-panel">
          <h2 className="vf-subhead">{t("profile.settings.section.audio")}</h2>
          <p className="vf-panel-text mt-0">{t("profile.settings.section.audio.body")}</p>
          <div className="mt-3">
            <AudioVoicePicker
              initialVoice={initialVoice}
              labels={{
                heading: t("profile.settings.audio.voice"),
                female: t("profile.settings.audio.female"),
                male: t("profile.settings.audio.male"),
                saved: t("common.savedItem"),
                failed: t("profile.settings.audio.failed"),
                ...loggedOut,
              }}
            />
          </div>
        </section>

        {/* Account: change password, log out of every device, delete account (Apple 5.1.1(v),
            Google Play). Two pages link to this heading, and the router gives it the focus on
            arrival, which a heading takes only with a tabIndex: without one Safari's keyboard
            stayed at the top of the page. */}
        <section className="vf-panel" aria-labelledby="account-heading">
          <h2 id="account-heading" tabIndex={-1} className="vf-subhead">
            {t("account.section")}
          </h2>
          <ChangePasswordForm
            labels={{
              heading: t("account.password.heading"),
              current: t("account.password.current"),
              newPassword: t("auth.reset.newPassword"),
              confirm: t("auth.reset.confirmPassword"),
              requirements: t("auth.passwordRequirements"),
              submit: t("account.password.submit"),
              changed: t("account.password.changed"),
              wrongCurrent: t("account.password.wrongCurrent"),
              weak: t("auth.weakPassword"),
              mismatch: t("auth.mismatch"),
              rateLimited: t("account.rateLimited"),
              error: t("auth.forgot.error"),
              ...loggedOut,
            }}
          />
          <hr className="vf-rule my-6" />
          <LogOutEverywhere
            account={user.id}
            labels={{
              heading: t("account.logoutAll.heading"),
              body: t("account.logoutAll.body"),
              confirmTitle: t("account.logoutAll.confirmTitle"),
              confirmBody: t("account.logoutAll.confirmBody"),
              cancel: t("common.cancel"),
              busy: t("account.logoutAll.busy"),
              rateLimited: t("account.rateLimited"),
              noAnswer: t("account.logoutAll.noAnswer"),
              failed: t("account.logoutAll.failed"),
            }}
          />
          <hr className="vf-rule my-6" />
          <DeleteAccountForm
            labels={{
              heading: t("account.delete.heading"),
              body: t("account.delete.body"),
              password: t("account.delete.password"),
              submit: t("account.delete.submit"),
              confirmTitle: t("account.delete.confirmTitle"),
              confirmBody: t("account.delete.confirmBody"),
              confirm: t("account.delete.confirm"),
              cancel: t("common.cancel"),
              wrongPassword: t("account.delete.wrongPassword"),
              rateLimited: t("account.rateLimited"),
              error: t("auth.forgot.error"),
              ...loggedOut,
            }}
          />
        </section>

        {/* Catholic rite section */}
        <section className="vf-panel">
          <h2 className="vf-subhead">{t("rite.label")}</h2>
          <p className="vf-panel-text mt-0">{t("rite.help")}</p>
          <div className="mt-3">
            <RitePicker
              initialRite={initialRite}
              label={t("rite.label")}
              savedLabel={t("common.savedItem")}
              failedLabel={t("profile.settings.audio.failed")}
              loggedOut={keptInBrowserLabels(t)}
              groups={CHURCH_GROUPS.map((g) => ({
                label: t(traditionLabelKey(g.tradition)),
                options: g.churches.map((value) => ({ value, label: t(churchLabelKey(value)) })),
              }))}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
