import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AgreementPage } from "@/components/legal/AgreementPage";
import { getTranslator } from "@/lib/i18n/server";
import { prisma } from "@/lib/db";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_PATH,
  AGREEMENT_VERSION,
  agreementDocument,
  agreementTextFor,
  shownAgreementLocale,
} from "@/lib/legal/agreement";
import { parseAgreement, withSectionAliases } from "@/lib/legal/markdown";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ version: string }>;
  searchParams: Promise<{ text?: string | string[] }>;
};

/** An earlier version's text in one language, or null: that version did not have it. */
const storedText = (version: string, locale: string) =>
  prisma.agreementVersion
    .findUnique({ where: { version_locale: { version, locale } } })
    .catch(() => null);

const isVersion = (version: string) => /^\d{4}-\d{2}-\d{2}$/.test(version);

/**
 * Titled with the version's name. An address that names no version is titled "Page not
 * found", as the page it gets is: Next puts this title in the place of that page's own, and
 * with none here the tab said the front page's.
 */
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { version } = await params;
  const robots = { index: false };
  const published =
    version === AGREEMENT_VERSION ||
    (isVersion(version) && (await storedText(version, "en")) !== null);
  const { t } = await getTranslator();
  if (!published) return { title: t("notFound.page.title"), robots };
  return { title: `${t("agreement.title")} · ${version}`, robots };
}

/**
 * Every published version, permanently, exactly as stored when it went out
 * (docs/legal/implementation.md §1.8). The current one is also served from code, so the
 * page works before its row is first written. One that was replaced says so under its title
 * and links to the current one.
 */
export default async function AgreementVersionRoute({ params, searchParams }: Props) {
  const { version } = await params;
  const { text } = await searchParams;
  const { t, locale } = await getTranslator();
  if (!isVersion(version)) notFound();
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
  const english = await storedText(version, "en");
  if (!english) notFound();
  const own = locale !== "en" ? await storedText(version, locale) : null;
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
      companion={
        version < AGREEMENT_VERSION
          ? { sentence: t("agreement.isEarlier"), href: AGREEMENT_PATH }
          : undefined
      }
    />
  );
}
