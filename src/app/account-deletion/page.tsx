import type { Metadata } from "next";
import Link from "next/link";

import { requireUser } from "@/lib/auth";
import { getTranslator } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return {
    title: t("account.deletion.title"),
    description: t("account.deletion.lede"),
    alternates: { canonical: "/account-deletion" },
  };
}

/**
 * The public account-deletion page (Google Play's account-deletion URL; Apple 5.1.1(v)):
 * how to delete a Via Fidei account in the apps and on the website, what is deleted,
 * and when. After a deletion on Settings the browser lands here with ?deleted=1, and the
 * page says so first.
 */
export default async function AccountDeletionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t } = await getTranslator();
  const deleted = (await searchParams).deleted === "1";
  const signedIn = deleted ? false : Boolean(await requireUser().catch(() => null));

  return (
    <article className="vf-detail">
      <header className="vf-detail-header">
        <p className="vf-eyebrow">Via Fidei</p>
        <h1 className="vf-detail-title">{t("account.deletion.title")}</h1>
        {deleted ? (
          <p role="status" className="vf-notice mt-3">
            {t("account.deletion.done")}
          </p>
        ) : null}
        <p className="vf-lede">{t("account.deletion.lede")}</p>
      </header>

      <section className="vf-detail-section">
        <h2 className="vf-subhead">{t("account.deletion.howHeading")}</h2>
        <div className="vf-reading break-words">
          <p>{t("account.deletion.appSteps")}</p>
          <p>{t("account.deletion.webSteps")}</p>
          <p>{t("account.deletion.cantSignIn")}</p>
        </div>
        {deleted ? null : (
          <div className="vf-panel-actions">
            <Link
              href={
                signedIn ? "/profile/settings#account-heading" : "/login?next=/profile/settings"
              }
              className="vf-btn vf-btn-primary"
            >
              {signedIn ? t("account.deletion.signedInCta") : t("account.deletion.signInCta")}
            </Link>
            <Link href="/forgot-password" className="vf-btn vf-btn-ghost">
              {t("auth.forgot")}
            </Link>
          </div>
        )}
      </section>

      <section className="vf-detail-section">
        <h2 className="vf-subhead">{t("account.deletion.whatHeading")}</h2>
        <div className="vf-reading break-words">
          <p>{t("account.deletion.what")}</p>
          <p>{t("account.deletion.kept")}</p>
          <p>{t("account.deletion.when")}</p>
        </div>
      </section>
    </article>
  );
}
