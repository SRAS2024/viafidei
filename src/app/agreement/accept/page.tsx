import Link from "next/link";
import { redirect } from "next/navigation";

import { TermsChanges } from "@/components/legal/TermsChanges";
import { AccountPage } from "@/components/profile/AccountPage";
import { requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth/safe-next";
import { agreementAcceptPath } from "@/lib/legal/accept-path";
import { agreementStatusFor } from "@/lib/legal/acceptance";
import { currentAgreement } from "@/lib/legal/agreement";
import { changesToAccept } from "@/lib/legal/changes";
import { agreementConsentLabels } from "@/lib/legal/labels";
import { getTranslator } from "@/lib/i18n/server";

import { AgreementAcceptForm } from "./AgreementAcceptForm";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("terms.title"), robots: { index: false } };
}

/**
 * The page a member meets once, at their next sign-in, when they have not agreed to the
 * current Terms & Conditions (the Via Fidei Agreement): what changed, the same one control
 * as the sign-up form, Continue, "Log out", and a way to delete the account instead. One
 * who has never agreed to any version is told what the last one that asked everyone changed.
 */
export default async function AgreementAcceptPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}) {
  const { next: rawNext, error: rawError } = await searchParams;
  const next = safeNextPath(rawNext) ?? "/profile";
  const user = await requireUser().catch(() => null);
  if (!user) redirect(`/login?next=${encodeURIComponent(agreementAcceptPath(next))}`);
  const status = await agreementStatusFor(user.id, "web").catch(() => null);
  if (status && !status.required) redirect(next);

  const { t, locale } = await getTranslator();
  const agreement = currentAgreement(locale);
  const { updated, changes } = await changesToAccept(user.id, locale);
  const error = typeof rawError === "string" ? rawError : null;

  return (
    <AccountPage
      title={t(updated ? "terms.updatedTitle" : "terms.title")}
      subtitle={changes.length > 0 ? undefined : t("terms.firstLead")}
    >
      {changes.length > 0 ? (
        <section aria-labelledby="terms-changes" className="vf-terms-updated">
          <h2 id="terms-changes" className="vf-subhead-sm">
            {t("terms.changesHeading")}
          </h2>
          <TermsChanges changes={changes} locale={locale} />
        </section>
      ) : null}
      <AgreementAcceptForm
        labels={{
          consent: agreementConsentLabels(t),
          submit: t("common.continue"),
          accepting: t("agreement.accepting"),
          accepted: t("terms.accepted"),
          failed: t("agreement.failed"),
          outdated: t("agreement.outdated"),
        }}
        version={agreement.version}
        sha256={agreement.sha256}
        next={next}
        error={error}
      />
      <form method="post" action="/api/auth/logout" className="mt-6">
        <button type="submit" className="vf-btn vf-btn-ghost vf-btn-block">
          {t("agreement.logOut")}
        </button>
      </form>
      <p className="mt-6 text-center">
        <Link href="/profile/settings#account-heading" className="vf-link-action">
          {t("agreement.deleteInstead")}
        </Link>
      </p>
    </AccountPage>
  );
}
