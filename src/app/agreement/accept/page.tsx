import Link from "next/link";
import { redirect } from "next/navigation";

import { AccountPage } from "@/components/profile/AccountPage";
import { requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth/safe-next";
import { agreementStatusFor } from "@/lib/legal/acceptance";
import { currentAgreement } from "@/lib/legal/agreement";
import { agreementConsentLabels } from "@/lib/legal/labels";
import { getTranslator } from "@/lib/i18n/server";

import { AgreementAcceptForm } from "./AgreementAcceptForm";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("agreement.title"), robots: { index: false } };
}

/**
 * The screen a member meets once, at their next sign-in, when they have not accepted
 * the current Via Fidei Agreement: the key points, a link to the whole text, the two
 * boxes, "Agree and continue", "Log out", and a way to delete the account instead.
 */
export default async function AgreementAcceptPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}) {
  const { next: rawNext, error: rawError } = await searchParams;
  const next = safeNextPath(rawNext) ?? "/profile";
  const user = await requireUser().catch(() => null);
  if (!user) redirect(`/login?next=${encodeURIComponent(`/agreement/accept?next=${next}`)}`);
  const status = await agreementStatusFor(user.id, "web").catch(() => null);
  if (status && !status.required) redirect(next);

  const { t, locale } = await getTranslator();
  const agreement = currentAgreement(locale);
  const error = typeof rawError === "string" ? rawError : null;

  return (
    <AccountPage title={t("agreement.title")} subtitle={t("agreement.interstitialLead")}>
      <AgreementAcceptForm
        labels={{
          consent: agreementConsentLabels(t),
          submit: t("agreement.submit"),
          accepting: t("agreement.accepting"),
          accepted: t("agreement.accepted"),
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
