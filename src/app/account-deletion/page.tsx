import type { Metadata } from "next";
import Link from "next/link";

import { ArrivalNotice } from "@/components/ui/ArrivalNotice";
import { requireUser } from "@/lib/auth";
import { getTranslator } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Who is reading: a member whose account was deleted a moment ago, when Settings sends the
 * browser here with ?deleted=1 and nobody is logged in any more; a member who is logged in,
 * whatever the address says; or anybody else.
 */
async function reader(searchParams: SearchParams): Promise<"deleted" | "member" | "visitor"> {
  if (await requireUser().catch(() => null)) return "member";
  return (await searchParams).deleted === "1" ? "deleted" : "visitor";
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { t } = await getTranslator();
  const canonical = { alternates: { canonical: "/account-deletion" } };
  // The title is the first thing a screen reader says of a page, and it said "Delete your
  // Via Fidei account" to somebody who had just done so.
  if ((await reader(searchParams)) === "deleted") {
    return { title: t("account.deletion.doneTitle"), ...canonical };
  }
  return {
    title: t("account.deletion.title"),
    description: t("account.deletion.lede"),
    ...canonical,
  };
}

/**
 * The public account-deletion page (Google Play's account-deletion URL; Apple 5.1.1(v)):
 * how to delete a Via Fidei account in the apps and on the website, what is deleted,
 * and when. After a deletion on Settings the browser lands here, and the page says that it
 * is done, and what was deleted and kept, in place of how to do it.
 */
export default async function AccountDeletionPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { t } = await getTranslator();
  const who = await reader(searchParams);

  if (who === "deleted") {
    return (
      <article className="vf-detail">
        <header className="vf-detail-header">
          <p className="vf-eyebrow">Via Fidei</p>
          <h1 className="vf-detail-title">{t("account.deletion.doneTitle")}</h1>
        </header>
        <ArrivalNotice text={t("account.deletion.done")} />
        <section className="vf-detail-section">
          <h2 className="vf-subhead">{t("account.deletion.whatHeading")}</h2>
          <div className="vf-reading break-words">
            <p>{t("account.deletion.what")}</p>
            <p>{t("account.deletion.kept")}</p>
          </div>
        </section>
      </article>
    );
  }

  const signedIn = who === "member";
  return (
    <article className="vf-detail">
      <header className="vf-detail-header">
        <p className="vf-eyebrow">Via Fidei</p>
        <h1 className="vf-detail-title">{t("account.deletion.title")}</h1>
        <p className="vf-lede">{t("account.deletion.lede")}</p>
      </header>

      <section className="vf-detail-section">
        <h2 className="vf-subhead">{t("account.deletion.howHeading")}</h2>
        <div className="vf-reading break-words">
          <p>{t("account.deletion.appSteps")}</p>
          <p>{t("account.deletion.webSteps")}</p>
          <p>{t("account.deletion.cantSignIn")}</p>
        </div>
        <div className="vf-panel-actions">
          <Link
            href={signedIn ? "/profile/settings#account-heading" : "/login?next=/profile/settings"}
            className="vf-btn vf-btn-primary"
          >
            {signedIn ? t("account.deletion.signedInCta") : t("account.deletion.signInCta")}
          </Link>
          <Link href="/forgot-password" className="vf-btn vf-btn-ghost">
            {t("auth.forgot")}
          </Link>
        </div>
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
