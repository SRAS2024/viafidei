import { notFound } from "next/navigation";

import { AgreementPage } from "@/components/legal/AgreementPage";
import { getTranslator } from "@/lib/i18n/server";
import { prisma } from "@/lib/db";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_VERSION,
  agreementDocument,
} from "@/lib/legal/agreement";
import { parseAgreement } from "@/lib/legal/markdown";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false } };

/**
 * Every published version, permanently, exactly as stored when it went out
 * (docs/legal/implementation.md §1.8). The current one is also served from code, so the
 * page works before its row is first written.
 */
export default async function AgreementVersionRoute({
  params,
}: {
  params: Promise<{ version: string }>;
}) {
  const { version } = await params;
  const { t, locale } = await getTranslator();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(version)) notFound();
  if (version === AGREEMENT_VERSION) {
    const doc = agreementDocument("en");
    return (
      <AgreementPage
        t={t}
        locale={locale}
        doc={doc}
        version={version}
        effectiveDate={AGREEMENT_EFFECTIVE_DATE}
        title={doc.title}
      />
    );
  }
  const row = await prisma.agreementVersion
    .findUnique({ where: { version_locale: { version, locale: "en" } } })
    .catch(() => null);
  if (!row) notFound();
  const doc = parseAgreement(row.body);
  return (
    <AgreementPage
      t={t}
      locale={locale}
      doc={doc}
      version={row.version}
      effectiveDate={row.effectiveAt.toISOString().slice(0, 10)}
      title={doc.title}
    />
  );
}
