import Link from "next/link";

import { AgreementBody } from "@/components/legal/AgreementBody";
import { formatEffectiveDate } from "@/lib/legal/agreement";
import type { AgreementDocument } from "@/lib/legal/markdown";

/**
 * /agreement, /agreement/{version} and /privacy: the Agreement's own words, in the
 * reader's language when it has a translation (the English text governs, and the page
 * links to it), inside the page's chrome in the reader's language.
 */
export function AgreementPage({
  doc,
  version,
  effectiveDate,
  title,
  partIds,
  lang = "en",
  path,
  hasTranslation = false,
  t,
  locale,
}: {
  doc: AgreementDocument;
  version: string;
  effectiveDate: string;
  /** The page's level-1 heading (in the Agreement's language). */
  title: string;
  partIds?: readonly string[];
  /** The language of the Agreement's words. */
  lang?: string;
  /** This page's path, for the link between the translation and the English text. */
  path?: string;
  /** True when the reader's language has its own text of this version. */
  hasTranslation?: boolean;
  /** The reader's translator and language (the page's chrome). */
  t: (key: string, vars?: Record<string, string | number>) => string;
  locale: string;
}) {
  const chromeLang = locale !== lang ? locale : undefined;
  let languageNote: React.ReactNode = null;
  if (lang !== "en") {
    // A translation: English governs, and the English text is one link away.
    languageNote = (
      <p className="vf-form-note">
        {t("agreement.englishGoverns")}{" "}
        {path ? (
          <Link href={`${path}?text=en`} hrefLang="en" className="vf-link">
            {t("agreement.readEnglish")}
          </Link>
        ) : null}
      </p>
    );
  } else if (locale !== "en") {
    languageNote = (
      <p className="vf-form-note">
        {hasTranslation
          ? t("agreement.englishGoverns")
          : `${t("agreement.englishShown")} ${t("agreement.englishGoverns")}`}
        {hasTranslation && path ? (
          <>
            {" "}
            <Link href={path} hrefLang={locale} className="vf-link">
              {t("agreement.readTranslation")}
            </Link>
          </>
        ) : null}
      </p>
    );
  }
  return (
    <article className="vf-detail">
      <header className="vf-detail-header">
        <p className="vf-eyebrow">Via Fidei</p>
        <h1 className="vf-detail-title" lang={lang !== locale ? lang : undefined}>
          {title}
        </h1>
        <p className="vf-lede">
          {t("agreement.version", { version, date: formatEffectiveDate(effectiveDate, locale) })}
        </p>
        {partIds ? (
          <p className="vf-lede">
            {t("agreement.privacyPart")}{" "}
            <Link href="/agreement" className="vf-link">
              {t("agreement.readWhole")}
            </Link>
          </p>
        ) : null}
        {languageNote}
      </header>
      <div lang={lang}>
        <AgreementBody
          doc={doc}
          partIds={partIds}
          showPreamble={!partIds}
          contentsLabel={t("agreement.contents")}
          backLabel={t("agreement.backToContents")}
          chromeLang={chromeLang}
        />
      </div>
    </article>
  );
}
