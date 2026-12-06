import { notFound } from "next/navigation";

import { AgreementPage } from "@/components/legal/AgreementPage";
import { getTranslator } from "@/lib/i18n/server";
import { prisma } from "@/lib/db";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_VERSION,
  agreementDocument,
  agreementTextFor,
  shownAgreementLocale,
} from "@/lib/legal/agreement";
import { parseAgreement, withSectionAliases } from "@/lib/legal/markdown";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false } };

/**
 * Every published version, permanently, exactly as stored when it went out
 * (docs/legal/implementation.md §1.8). The current one is also served from code, so the
 * page works before its row is first written.
 */
export default async function AgreementVersionRoute({
  params,
  searchParams,
}: {
  params: Promise<{ version: string }>;
  searchParams: Promise<{ text?: string | string[] }>;
}) {
  const { version } = await params;
  const { text } = await searchParams;
  const { t, locale } = await getTranslator();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(version)) notFound();
  const path = `/agreement/${version}`;
  if (version === AGREEMENT_VERSION) {
    const lang = shownAgreementLocale(locale, text);
    const doc = agreementDocument(lang);
    return (
      <AgreementPage
        t={t}
        locale={locale}
        doc={doc}
        lang={lang}
        path={path}
        hasTranslation={agreementTextFor(locale) !== null}
        version={version}
        effectiveDate={AGREEMENT_EFFECTIVE_DATE}
        title={doc.title}
      />
    );
  }
  // An earlier version, exactly as stored: in the reader's language when that version had
  // a text in it (and the English is not asked for), otherwise the English.
  const find = (rowLocale: string) =>
    prisma.agreementVersion
      .findUnique({ where: { version_locale: { version, locale: rowLocale } } })
      .catch(() => null);
  const english = await find("en");
  if (!english) notFound();
  const own = locale !== "en" ? await find(locale) : null;
  const row = own && text !== "en" ? own : english;
  const doc = withSectionAliases(parseAgreement(row.body), parseAgreement(english.body));
  return (
    <AgreementPage
      t={t}
      locale={locale}
      doc={doc}
      lang={row.locale}
      path={path}
      hasTranslation={own !== null}
      version={row.version}
      effectiveDate={row.effectiveAt.toISOString().slice(0, 10)}
      title={doc.title}
    />
  );
}
